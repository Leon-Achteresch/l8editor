import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export function createInbox(name: string, receive: (payload: unknown) => void) {
  let listening: Promise<unknown> | null = null;
  return async function open() {
    if (!isTauri()) return;
    listening ??= listen(name, (event) => receive(event.payload));
    try { await listening; }
    catch (cause) { listening = null; throw cause; }
  };
}
