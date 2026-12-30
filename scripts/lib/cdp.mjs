const CONNECT_TIMEOUT_MS = 90_000;
const RETRY_MS = 250;
const POLL_MS = 50;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isPage = (target) => target.type === "page";

async function findPage(port, deadline, retryMs, wanted) {
  while (Date.now() < deadline) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find((target) => wanted(target) && target.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch { await pause(retryMs); continue; }
    await pause(retryMs);
  }
  throw new Error(`No WebView page on CDP port ${port}`);
}

export async function connectPage(port, retryMs = RETRY_MS, wanted = isPage) {
  const socket = new WebSocket(await findPage(port, Date.now() + CONNECT_TIMEOUT_MS, retryMs, wanted));
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error("CDP connection failed")); });
  const waiting = new Map();
  let next = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const entry = waiting.get(message.id);
    if (!entry) return;
    waiting.delete(message.id);
    if (message.error) entry.reject(new Error(message.error.message));
    else entry.resolve(message.result);
  };
  socket.onclose = () => { for (const entry of waiting.values()) entry.reject(new Error("CDP connection closed")); waiting.clear(); };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? String(exceptionDetails.exception?.value ?? exceptionDetails.text));
    return result.value;
  };
  const until = async (expression, timeoutMs = 30_000) => {
    const deadline = Date.now() + timeoutMs;
    let failure = "";
    while (Date.now() < deadline) {
      try {
        if (await evaluate(`Boolean(${expression})`)) return;
      } catch (error) {
        if (socket.readyState !== WebSocket.OPEN) throw error;
        failure = ` (${error.message})`;
      }
      await pause(POLL_MS);
    }
    throw new Error(`Timed out: ${expression}${failure}`);
  };
  const reload = async (ready, timeoutMs = 60_000) => {
    await evaluate("window.__beforeReload = true");
    await send("Page.reload");
    await until(`!window.__beforeReload && document.readyState === "complete" && Boolean(${ready})`, timeoutMs);
  };
  const screenshot = async (path) => {
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await Bun.write(path, Buffer.from(data, "base64"));
  };
  return { send, evaluate, until, reload, screenshot, close: () => socket.close() };
}
