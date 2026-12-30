import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { connectPage } from "./cdp.mjs";
import { bundleStageRuntime } from "./stage-runtime.mjs";

const EDGE_PATHS = [
  process.env.STAGE_BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/microsoft-edge",
];
const EXIT_WAIT_MS = 3_000;
const REMOVE_ATTEMPTS = 40;
const REMOVE_PAUSE_MS = 500;
const MAX_FRAME_BYTES = 256 * 1024 * 1024;
const run = promisify(execFile);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const boot = readFileSync(new URL("../../src-tauri/src/studio/stage/boot.js", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const bootHash = createHash("sha256").update(boot).digest("base64");
const bootPage = `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden;background:transparent}</style></head><body><script>${boot}</script></body></html>`;

const policy = (own) => `default-src 'none'; script-src 'sha256-${bootHash}' 'unsafe-eval'; style-src 'unsafe-inline'; connect-src ${own}; img-src ${own}; font-src ${own}; media-src ${own}; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-scripts`;

async function stageHost(job, options) {
  const runtime = await (await fetch("/runtime.js")).text();
  const channel = new MessageChannel();
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  Object.assign(frame.style, { position: "fixed", top: "0", right: "100%", width: `${job.width}px`, height: `${job.height}px`, border: "0" });
  frame.src = "/frame";
  const loaded = new Promise((resolve) => { frame.onload = resolve; });
  document.body.append(frame);
  await loaded;
  const result = { frames: [], layouts: [], log: [], sound: null, error: null, ready: null };
  const answers = new Map();
  const answer = (key) => {
    if (!answers.has(key)) {
      const entry = {};
      entry.promise = new Promise((resolve, reject) => Object.assign(entry, { resolve, reject }));
      entry.promise.catch(() => undefined);
      answers.set(key, entry);
    }
    return answers.get(key);
  };
  const failed = answer("failed");
  const receive = (key) => Promise.race([answer(key).promise, failed.promise]);
  channel.port1.onmessage = ({ data }) => {
    if (data.type === "log") result.log.push(data.line);
    else if (data.type === "failed") failed.reject(Object.assign(new Error(data.message), { line: data.line }));
    else answer("index" in data ? `${data.type}:${data.index}` : data.type).resolve(data);
  };
  frame.contentWindow.postMessage({ type: "boot", runtime }, "*", [channel.port2]);
  const post = (request) => channel.port1.postMessage(request);
  const store = (path, body) => fetch(path, { method: "POST", body });
  const started = performance.now();
  try {
    post({ type: "start", job });
    result.ready = await receive("ready");
    result.startMs = Math.round(performance.now() - started);
    const indexes = job.indexes ?? Array.from({ length: result.ready.frames }, (_, index) => index);
    const size = { width: options.width ?? job.width, height: options.height ?? job.height };
    const ask = (index) => {
      if (index === undefined) return;
      answers.delete(`frame:${index}`);
      post({ type: "frame", index, ...size });
    };
    ask(indexes[0]);
    let before = performance.now();
    for (const [position, index] of indexes.entries()) {
      const next = indexes[position + 1];
      if (next !== index) ask(next);
      const reply = await receive(`frame:${index}`);
      if (next === index) ask(next);
      const now = performance.now();
      result.frames.push({ index, ms: Math.round(now - before) });
      before = now;
      if (!options.bench) await store(`/pixels?run=${options.run}&position=${position}&index=${index}&width=${reply.width}&height=${reply.height}`, reply.pixels);
      if (options.layout) {
        post({ type: "layout", index });
        result.layouts.push({ index, objects: (await receive(`layout:${index}`)).objects });
        answers.delete(`layout:${index}`);
      }
    }
    if (options.sound && result.ready.hasSound) {
      const asked = performance.now();
      post({ type: "sound" });
      const { samples } = await receive("sound");
      result.soundMs = Math.round(performance.now() - asked);
      if (samples) await store(`/sound?run=${options.run}`, samples);
    }
  } catch (error) {
    result.error = { message: error.message, line: error.line };
  }
  channel.port1.close();
  frame.remove();
  return result;
}

async function removeProfile(path) {
  for (let attempt = 0; attempt < REMOVE_ATTEMPTS; attempt++) {
    try { return await rm(path, { recursive: true, force: true }); }
    catch { await pause(REMOVE_PAUSE_MS); }
  }
  console.warn(`Browserprofil liegt noch unter ${path}.`);
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_FRAME_BYTES) throw new Error("Zu viele Daten in einer Anfrage.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function videoFrame(path, query) {
  const { stdout } = await run("ffmpeg", ["-v", "error", "-ss", query.get("t") ?? "0", "-i", path, "-frames:v", "1", "-vf", `scale=${Number(query.get("w")) || 1280}:-2`, "-f", "image2pipe", "-c:v", "png", "-"], { encoding: "buffer", maxBuffer: MAX_FRAME_BYTES });
  return stdout;
}

function serve(runtime, files, receivers) {
  return createServer(async (request, response) => {
    const url = new URL(request.url, "http://stage");
    const reply = (type, body, headers = {}) => { response.writeHead(200, { "content-type": type, "cache-control": "no-store", ...headers }); response.end(body); };
    try {
      if (request.method === "POST") {
        const body = await readBody(request);
        await receivers.get(Number(url.searchParams.get("run")))?.(url.pathname, url.searchParams, body);
        return reply("text/plain", "ok");
      }
      if (url.pathname === "/host") return reply("text/html", "<!doctype html><meta charset=utf-8><title>stage</title><body></body>");
      if (url.pathname === "/runtime.js") return reply("text/javascript; charset=utf-8", runtime);
      if (url.pathname === "/frame") {
        return reply("text/html; charset=utf-8", bootPage, { "content-security-policy": policy(`http://${request.headers.host} data: blob:`) });
      }
      const file = files.get(url.pathname);
      if (!file) { response.writeHead(404); return response.end(); }
      const body = url.searchParams.has("t") ? await videoFrame(file, url.searchParams) : readFileSync(file);
      return reply(file.endsWith(".svg") ? "image/svg+xml" : "application/octet-stream", body, { "access-control-allow-origin": "*" });
    } catch (error) {
      response.writeHead(500);
      return response.end(String(error));
    }
  });
}

export async function openStageBrowser() {
  const edge = EDGE_PATHS.find((path) => path && existsSync(path));
  if (!edge) throw new Error("Microsoft Edge fehlt. STAGE_BROWSER auf einen Chromium-Browser setzen.");
  const { code } = await bundleStageRuntime();
  const files = new Map();
  const receivers = new Map();
  const server = serve(code, files, receivers);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = mkdtempSync(join(tmpdir(), "l8-stage-"));
  const child = spawn(edge, ["--headless=new", "--inprivate", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--mute-audio", "--window-size=800,600", `${origin}/host`], { stdio: ["ignore", "ignore", "pipe"] });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const port = await new Promise((resolve, reject) => {
    let text = "";
    child.stderr.on("data", (chunk) => {
      text += chunk;
      const found = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(text);
      if (found) resolve(Number(found[1]));
    });
    child.once("exit", () => reject(new Error(`Der Browser ist beim Start beendet worden: ${text.slice(-400)}`)));
  });
  const page = await connectPage(port);
  await page.until("location.pathname === '/host' && document.body");
  let runs = 0;
  return {
    page,
    addFile(path) {
      const url = `/files/${files.size}-${path.split(/[\\/]/).pop().replace(/[^\w.-]/g, "_")}`;
      files.set(url, path);
      return origin + url;
    },
    async run(job, { onFrame, onSound, ...options } = {}) {
      const number = ++runs;
      receivers.set(number, async (path, query, body) => {
        if (path === "/sound") return onSound?.(new Float32Array(body.buffer, body.byteOffset, body.byteLength / 4));
        return onFrame?.({ position: Number(query.get("position")), index: Number(query.get("index")), width: Number(query.get("width")), height: Number(query.get("height")), pixels: body });
      });
      const result = await page.evaluate(`(${stageHost})(${JSON.stringify(job)}, ${JSON.stringify({ ...options, run: number })})`);
      receivers.delete(number);
      return result;
    },
    async close() {
      await page.send("Browser.close").catch(() => undefined);
      page.close();
      await Promise.race([exited, pause(EXIT_WAIT_MS)]);
      if (child.exitCode === null) child.kill();
      server.close();
      server.closeAllConnections();
      await removeProfile(profile);
    },
  };
}
