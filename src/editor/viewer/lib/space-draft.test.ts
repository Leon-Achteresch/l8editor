import { describe, expect, it } from "vitest";
import { transformBatch, transformDraft } from "./geometry";
import { cameraBatch, hasActiveCamera } from "./camera-gesture";
import { canvasGesture, viewerLayer } from "../test/fixtures";
import type { ViewerLayer } from "../types/scene";

const solid = viewerLayer({
  position: [100, 60, 40], rotation: 10,
  space: { pivot: [100, 60], mirrored: false, right: [2, 0, 0.5], down: [0, 2, 0], rotationX: 5, rotationY: -20 },
});

describe("3D-Ebenen im Viewer", () => {
  it("verschiebt entlang der Bildebene der Kamera", () => {
    const draft = transformDraft(solid, canvasGesture({ start: [100, 60], current: [110, 40] }));
    expect(draft.position).toEqual([120, 20, 45]);
    expect(draft.quad[0]).toEqual([70, 20]);
    expect(draft.layer.space?.pivot).toEqual([110, 40]);
  });

  it("dreht auch von hinten gesehen mit dem Zeiger", () => {
    const quarter = canvasGesture({ mode: "rotate", start: [140, 60], current: [100, 100] });
    expect(transformDraft(solid, quarter).rotation).toBe(100);
    const behind: ViewerLayer = { ...solid, space: solid.space && { ...solid.space, mirrored: true } };
    expect(transformDraft(behind, quarter).rotation).toBe(-80);
  });

  it("skaliert alle drei Achsen gleich", () => {
    const draft = transformDraft(solid, canvasGesture({ mode: "scale", start: [140, 80], current: [180, 100] }));
    expect(draft.scale.map(Math.round)).toEqual([200, 200, 200]);
  });

  it("kippt und schwenkt mit dem Drehgriff und rastet mit Shift ein", () => {
    const free = transformDraft(solid, canvasGesture({ mode: "orbit", start: [100, 60], current: [200, 160] }));
    expect(free.tilt).toEqual([20, -35]);
    const snapped = transformDraft(solid, canvasGesture({ mode: "orbit", start: [100, 60], current: [200, 180], shift: true }));
    expect(snapped.tilt).toEqual([30, -30]);
    const { steps } = transformBatch(1, 0, [free], "orbit", [1]);
    expect(steps.slice(1).map((step) => [step.params.path, step.params.value])).toEqual([["transform/rotationX", 20], ["transform/rotationY", -35]]);
  });

  it("schreibt bei getrennten Achsen auch die Tiefe", () => {
    const layer: ViewerLayer = { ...solid, separated: true };
    const { steps } = transformBatch(1, 0, [transformDraft(layer, canvasGesture())], "move", [1]);
    expect(steps.slice(1).map((step) => step.params.path)).toEqual(["transform/positionX", "transform/positionY", "transform/positionZ"]);
  });
});

describe("Kamera-Werkzeug", () => {
  const gesture = canvasGesture({ mode: "camera", start: [0, 0], current: [50, -25] });

  it("legt beim ersten Ziehen eine Kamera an und behält die Auswahl", () => {
    const { steps } = cameraBatch(7, gesture, false, [3]);
    expect(steps.map((step) => step.command)).toEqual(["layer.newCamera", "camera.orbit", "layer.select"]);
    expect(steps[2].params).toEqual({ comp: 7, layers: [3] });
  });

  it("wechselt mit Shift und Alt zwischen Drehen, Verschieben und Fahren", () => {
    const command = (keys: object) => cameraBatch(7, { ...gesture, ...keys }, true, []).steps[0];
    expect(command({})).toEqual({ command: "camera.orbit", params: { comp: 7, yaw: -7.5, pitch: 3.75 } });
    expect(command({ shift: true })).toEqual({ command: "camera.pan", params: { comp: 7, dx: 50, dy: -25 } });
    expect(command({ alt: true })).toEqual({ command: "camera.dolly", params: { comp: 7, amount: 100 } });
  });

  it("erkennt nur eine zum Zeitpunkt sichtbare Kamera", () => {
    const camera = { id: 1, name: "Kamera", type: "Camera", in: 1, out: 3, start: 0, stretch: 100 };
    const comp = (layer: object) => ({ id: 1, name: "C", width: 1, height: 1, duration: 4, frameRate: 30, layers: [{ ...camera, ...layer }] });
    expect(hasActiveCamera(comp({}), 2)).toBe(true);
    expect(hasActiveCamera(comp({}), 0)).toBe(false);
    expect(hasActiveCamera(comp({ switches: { video: false } }), 2)).toBe(false);
  });
});
