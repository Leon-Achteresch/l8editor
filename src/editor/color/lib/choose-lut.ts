import { isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export async function chooseLut() {
  if (!isTauri()) throw new Error("LUT-Dateien lassen sich nur in der Desktop-App auswählen.");
  return open({ title: "LUT auswählen", filters: [{ name: "LUT", extensions: ["cube"] }], multiple: false, directory: false });
}
