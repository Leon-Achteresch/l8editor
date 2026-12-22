import { expect, it } from "vitest";
import { openFakeWebView, runScript } from "./lib/fake-webview.mjs";

const LAYER = 7;
const START = [[100, 100], [200, 100], [200, 200], [100, 200]];

function openFakeViewer({ dropOffset }) {
  let committed = START;
  let shown = START;
  let grip = null;
  const moved = (event, offset = 0) => START.map(([x, y]) => [x + event.x - grip.x + offset, y + event.y - grip.y]);
  return openFakeWebView({
    html: `<div class="canvas-viewport" aria-busy="false"><div class="canvas-stage"><canvas></canvas>
      <svg class="canvas-selection"><polygon points=""></polygon></svg>
      <button aria-label="Skalieren unten rechts"></button><button aria-label="Drehen"></button></div></div>`,
    engine(command, params) {
      if (command === "comp.settings") return { frameRate: params.frameRate, duration: 10, width: params.width, height: params.height };
      if (command === "edit.undo") committed = START;
      if (command === "l8.snapshot") return { viewer: [{ id: LAYER, isText: true, editable: true, quad: committed }] };
    },
    onMouse(event) {
      if (event.type === "mousePressed") grip = event;
      shown = moved(event);
      document.querySelector("polygon").setAttribute("points", shown.map((corner) => corner.join(",")).join(" "));
      if (event.type === "mouseMoved") new WebGL2RenderingContext(document.querySelector("canvas")).drawArrays();
      if (event.type === "mouseReleased") committed = moved(event, dropOffset);
    },
  });
}

const drag = async (dropOffset, mode) => {
  const viewer = await openFakeViewer({ dropOffset });
  try { return await runScript("scripts/drag-pacing.mjs", ["--port", viewer.port, "--mode", mode, "--fps", 10, "--seconds", 1, "--p95", 1000]); }
  finally { viewer.close(); }
};

it("accepts a drag that ends where it was shown and can be undone in one step", async () => {
  const { code, output } = await drag(0, "move,rotate");
  expect(output).toContain("BESTANDEN  demo · move");
  expect(output).toContain("BESTANDEN  demo · rotate");
  expect(code).toBe(0);
}, 60_000);

it("reports a layer that jumps when it is dropped", async () => {
  const { code, output } = await drag(2, "move");
  expect(output).toContain("Endlage weicht um 2 px vom letzten Bild ab");
  expect(code).toBe(1);
}, 60_000);
