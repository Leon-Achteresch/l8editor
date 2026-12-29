import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";

const HANDSHAKE_SUFFIX = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const TEXT_FRAME = 1;
const CLOSE_FRAME = 8;
const DISPLAY_MS = 16;

function takeFrame(buffer) {
  if (buffer.length < 2) return null;
  const short = buffer[1] & 0x7f;
  const lengthBytes = short === 126 ? 2 : short === 127 ? 8 : 0;
  const maskAt = 2 + lengthBytes;
  if (buffer.length < maskAt + 4) return null;
  const length = lengthBytes === 0 ? short : lengthBytes === 2 ? buffer.readUInt16BE(2) : Number(buffer.readBigUInt64BE(2));
  const start = maskAt + 4;
  if (buffer.length < start + length) return null;
  const text = Buffer.from(buffer.subarray(start, start + length).map((byte, index) => byte ^ buffer[maskAt + index % 4])).toString("utf8");
  return { opcode: buffer[0] & 0x0f, text, rest: buffer.subarray(start + length) };
}

function textFrame(text) {
  const payload = Buffer.from(text);
  const header = Buffer.alloc(payload.length < 126 ? 2 : payload.length < 65_536 ? 4 : 10);
  header[0] = 0x80 | TEXT_FRAME;
  if (payload.length < 126) header[1] = payload.length;
  else if (payload.length < 65_536) { header[1] = 126; header.writeUInt16BE(payload.length, 2); }
  else { header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2); }
  return Buffer.concat([header, payload]);
}

function trackTimers() {
  const { setInterval: every, clearInterval: stop, requestAnimationFrame: frame } = globalThis;
  const timers = new Set();
  const track = (timer) => { timers.add(timer); return timer; };
  globalThis.setInterval = (...args) => track(every(...args));
  globalThis.requestAnimationFrame = (callback) => track(setTimeout(() => callback(performance.now()), DISPLAY_MS));
  return {
    clear() { for (const timer of timers) { stop(timer); clearTimeout(timer); } timers.clear(); },
    restore() { this.clear(); globalThis.setInterval = every; globalThis.requestAnimationFrame = frame; },
  };
}

function installCanvasStubs() {
  const context = () => class { constructor(canvas) { this.canvas = canvas; } putImageData() {} drawArrays() {} };
  globalThis.CanvasRenderingContext2D = context();
  globalThis.WebGL2RenderingContext = context();
  HTMLCanvasElement.prototype.getContext = function () {
    return { drawImage() {}, getImageData: (_x, _y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) };
  };
}

export async function openFakeWebView({ html, engine, state, onLoad = () => {}, onMouse = () => {} }) {
  const timers = trackTimers();
  const load = () => {
    timers.clear();
    delete window.__beforeReload;
    installCanvasStubs();
    window.__TAURI_INTERNALS__ = { invoke: async (_name, { command, params }) => engine(command, params) ?? null };
    document.body.innerHTML = html;
    onLoad();
  };
  const methods = {
    "Runtime.evaluate": async ({ expression }) => {
      try {
        const value = await (0, eval)(expression);
        if (value instanceof Node) throw new Error("Object reference chain is too long");
        return { result: { value } };
      }
      catch (error) { return { exceptionDetails: { exception: { description: String(error) } } }; }
    },
    "Page.reload": async () => { load(); return {}; },
    "Input.dispatchMouseEvent": async (event) => { onMouse(event); return {}; },
  };
  const server = createServer((_request, response) => {
    response.end(JSON.stringify([{ type: "page", webSocketDebuggerUrl: `ws://127.0.0.1:${server.address().port}/page` }]));
  });
  const sockets = new Set();
  server.on("upgrade", (request, socket) => {
    sockets.add(socket);
    const accept = createHash("sha1").update(request.headers["sec-websocket-key"] + HANDSHAKE_SUFFIX).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    let received = Buffer.alloc(0);
    socket.on("error", () => socket.destroy());
    socket.on("data", (chunk) => {
      received = Buffer.concat([received, chunk]);
      for (let frame = takeFrame(received); frame; frame = takeFrame(received)) {
        received = frame.rest;
        if (frame.opcode === CLOSE_FRAME) { socket.end(); return; }
        if (frame.opcode !== TEXT_FRAME) continue;
        const { id, method, params } = JSON.parse(frame.text);
        void methods[method](params).then((result) => { if (!socket.destroyed) socket.write(textFrame(JSON.stringify({ id, result }))); });
      }
    });
  });
  load();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    state,
    port: server.address().port,
    close() { timers.restore(); for (const socket of sockets) socket.destroy(); server.close(); },
  };
}

export function runScript(script, args) {
  return new Promise((resolve, reject) => {
    const child = spawn("bun", [script, ...args.map(String)]);
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { output += chunk; });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
}
