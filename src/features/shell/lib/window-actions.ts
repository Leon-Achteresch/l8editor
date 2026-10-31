import { getCurrentWindow } from "@tauri-apps/api/window";

export async function runWindowAction(action: "minimize" | "toggleMaximize" | "close") {
  await getCurrentWindow()[action]();
}
