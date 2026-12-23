import type { ExecuteCommand } from "@/editor/inspector/types/properties";

export const FIRST_STEPS_COMMAND = "app.firstSteps";
export const FIRST_STEPS_EVENT = "l8:first-steps";
const BACKGROUND = "#1f3d36";
const INK = "#fdfbf6";

export function openFirstSteps() {
  window.location.hash = "/";
  window.dispatchEvent(new CustomEvent(FIRST_STEPS_EVENT));
}

export async function openSampleProject(execute: ExecuteCommand) {
  if (!await execute("file.newProject")) return false;
  return execute("engine.batch", { label: "Beispielprojekt", steps: [
    { command: "comp.new", params: { name: "Mein erstes Video", width: 1920, height: 1080, frameRate: 30, duration: 5 } },
    { command: "layer.newSolid", params: { name: "Hintergrund", color: BACKGROUND } },
    { command: "layer.newText", params: { name: "Titel", text: "Hallo!", size: 200, fill: INK } },
    { command: "layer.centerAnchor", params: {} },
    { command: "layer.select", params: { layers: [] } },
    { command: "time.set", params: { time: 0 } },
  ] });
}
