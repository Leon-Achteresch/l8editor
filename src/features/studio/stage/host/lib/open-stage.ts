import { convertFileSrc } from "@tauri-apps/api/core";
import { deferred } from "@/lib/deferred";
import type { StageOpener } from "../types/stage-host";

const PROTOCOL = "l8scene";
const ANY_ORIGIN = "*";

export function createStageOpener(loadRuntime: () => Promise<string>): StageOpener {
  return async ({ width, height }) => {
    const runtime = await loadRuntime();
    const channel = new MessageChannel();
    const loaded = deferred<void>();
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.inert = true;
    Object.assign(frame.style, { position: "fixed", top: "0", right: "100%", width: `${width}px`, height: `${height}px`, border: "0", pointerEvents: "none" });
    frame.addEventListener("load", () => {
      frame.contentWindow?.postMessage({ type: "boot", runtime }, ANY_ORIGIN, [channel.port2]);
      loaded.resolve();
    }, { once: true });
    frame.src = convertFileSrc("", PROTOCOL);
    document.body.append(frame);
    return { port: channel.port1, loaded: loaded.promise, close: () => frame.remove() };
  };
}
