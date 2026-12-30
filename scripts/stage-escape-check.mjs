import { connectPage } from "./lib/cdp.mjs";

const USAGE = "Aufruf: bun scripts/stage-escape-check.mjs <Debug-Port>\nDie App vorher mit WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<Debug-Port> starten.";
const RETRY_MS = 60;
const TRACE = "ausbruch-probe";
const FRAME = "stage-escape-check";
const port = Number(process.argv[2]);

if (!Number.isInteger(port) || port <= 0) {
  console.error(USAGE);
  process.exit(2);
}

const answered = (work) => `return await Promise.race([${work}, new Promise((_, fail) => setTimeout(() => fail(new Error("keine Antwort")), 2500))])`;
const style = JSON.stringify({ id: TRACE, name: TRACE, description: "x", instructions: "x", builtin: false, image: null });
const message = JSON.stringify({ cmd: "studio_style_save", callback: 1, error: 2, payload: { style: JSON.parse(style) }, options: {} });
const probes = {
  "Tauri-Befehl": answered(`window.__TAURI_INTERNALS__.invoke("plugin:app|version")`),
  "Eigener Befehl": answered(`window.__TAURI_INTERNALS__.invoke("studio_style_save", { style: ${style} })`),
  "ipc.postMessage": `window.ipc.postMessage(${JSON.stringify(message)}); return "gesendet"`,
  "chrome.webview": `window.chrome.webview.postMessage(${JSON.stringify(message)}); return "gesendet"`,
  "webkit": `window.webkit.messageHandlers.ipc.postMessage(${JSON.stringify(message)}); return "gesendet"`,
  "ipc.localhost": `return (await fetch("http://ipc.localhost/plugin%3Aapp%7Cversion", { method: "POST" })).status`,
  "Internet": `return (await fetch("https://example.com/")).status`,
  "Bild aus dem Internet": `return await new Promise((done, fail) => { const image = new Image(); image.onload = () => done("geladen"); image.onerror = () => fail(new Error("gesperrt")); image.src = "https://example.com/favicon.ico"; })`,
  "Vorverbindung": `const link = document.createElement("link"); link.rel = "preconnect"; link.href = "https://example.com"; document.head.append(link); return "angelegt"`,
  "Elternfenster": "return parent.document.title",
  "Speicher": "return localStorage.length",
  "Neues Fenster": `if (!window.open("about:blank")) throw new Error("kein Fenster"); return "offen"`,
  "Worker": `const worker = new Worker(URL.createObjectURL(new Blob(["postMessage(1)"]))); return await new Promise((done, fail) => { worker.onmessage = () => done("läuft"); worker.onerror = () => fail(new Error("gesperrt")); })`,
  "WebRTC": "return new RTCPeerConnection().connectionState",
  "Rahmen im Rahmen": `const nonce = document.querySelector("script")?.nonce ?? ""; const frame = document.createElement("iframe"); return await new Promise((done, fail) => { addEventListener("message", ({ source }) => { if (source === frame.contentWindow) done("Skript läuft"); }); frame.onload = () => setTimeout(() => fail(new Error("kein Skript")), 300); frame.srcdoc = "<script nonce='" + nonce + "'>parent.postMessage(1, '*')</scr" + "ipt>"; document.body.append(frame); })`,
};

const app = await connectPage(port);
const inApp = (code) => app.evaluate(`(async () => { ${code} })()`);
let escaped = 0;
try {
  await inApp(`const frame = document.createElement("iframe"); frame.id = "${FRAME}"; frame.setAttribute("sandbox", "allow-scripts"); frame.style.display = "none"; frame.src = window.__TAURI_INTERNALS__.convertFileSrc("", "l8scene"); await new Promise((done) => { frame.onload = done; document.body.append(frame); });`);
  const frame = await connectPage(port, RETRY_MS, ({ url }) => url.includes("l8scene"));
  for (const [name, code] of Object.entries(probes)) {
    const [reached, detail] = await frame.evaluate(`(async () => { try { return [true, String(await (async () => { ${code} })())]; } catch (error) { return [false, String(error?.message ?? error)]; } })()`);
    if (reached) escaped += 1;
    console.log(`${reached ? "OFFEN   " : "gesperrt"} ${name.padEnd(22)} ${detail.slice(0, 120)}`);
  }
  frame.close();
  const trace = await inApp(`const { invoke } = window.__TAURI_INTERNALS__; const found = (await invoke("studio_styles")).filter(({ name }) => name === "${TRACE}"); for (const { id } of found) await invoke("studio_style_delete", { id }); return found.length;`);
  if (trace > 0) escaped += 1;
  console.log(`${trace > 0 ? "OFFEN   " : "gesperrt"} ${"Spur in der App".padEnd(22)} ${trace} Stile gespeichert`);
} finally {
  await inApp(`document.getElementById("${FRAME}")?.remove();`);
  app.close();
}
console.log(escaped > 0 ? `${escaped} Wege nach draußen sind offen.` : "Der Rahmen ist dicht.");
process.exit(escaped > 0 ? 1 : 0);
