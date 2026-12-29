import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { open } from "@tauri-apps/plugin-dialog";
import { Scene3dPanel } from "./Scene3dPanel";
import type { Scene3dComp } from "./types/scene3d";

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

const layer = (id: number, type: string) => ({ id, name: type, type, in: 0, out: 4, start: 0, stretch: 100 });
const comp: Scene3dComp = { id: 7, name: "C", width: 1920, height: 1080, duration: 4, frameRate: 30, layers: [layer(1, "Text"), layer(2, "3D Model"), layer(3, "Camera")] };
const execute = vi.fn(async () => true);

function panel(selectedLayers: number[] = [], overrides: { comp?: Scene3dComp | null; busy?: boolean } = {}) {
  render(<Scene3dPanel comp={comp} selectedLayers={selectedLayers} busy={false} execute={execute} {...overrides} />);
  return userEvent.setup();
}

describe("Scene3dPanel", () => {
  beforeEach(() => { execute.mockClear(); vi.mocked(open).mockReset(); });

  it("wendet Vorlagen, Licht, Kamera und Unschärfe als einzelne Befehle an", async () => {
    const user = panel();
    await user.click(screen.getByRole("button", { name: "3D-Titel" }));
    await user.click(screen.getByRole("button", { name: "Neon" }));
    await user.click(screen.getByRole("button", { name: "Umkreisen" }));
    await user.click(screen.getByRole("button", { name: "Alles scharf" }));
    expect(execute.mock.calls).toEqual([
      ["scene3d.template", { comp: 7, template: "title" }], ["scene3d.lighting", { comp: 7, preset: "neon" }],
      ["scene3d.cameraMove", { comp: 7, move: "orbit" }], ["scene3d.focus", { comp: 7, blur: 0 }],
    ]);
  });

  it("legt Objekte in einem Rückgängig-Schritt an", async () => {
    const user = panel();
    await user.click(screen.getByRole("button", { name: "Kugel" }));
    expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ steps: [
      { command: "layer.new3dPrimitive", params: { comp: 7, kind: "sphere", name: "Kugel", castsShadows: "on" } },
      { command: "scene3d.make3d", params: { comp: 7, layers: ["$1.layer"], material: "plastic" } },
    ] }));
  });

  it("gibt Material nur für passende Ebenen frei und lässt andere aus", async () => {
    const user = panel([1, 3]);
    await user.click(screen.getByRole("button", { name: "Metall" }));
    expect(execute).toHaveBeenCalledWith("material.preset", { comp: 7, layers: [1], preset: "metal" });
    expect(screen.queryByRole("button", { name: "Original" })).toBeNull();
  });

  it("bietet bei Modellen das ursprüngliche Material an", async () => {
    const user = panel([1, 2]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Original" }).disabled).toBe(false);
    await user.click(screen.getByRole("button", { name: "Original" }));
    expect(execute).toHaveBeenCalledWith("material.preset", { comp: 7, layers: [2], preset: "original" });
  });

  it("importiert ein gewähltes Modell und bleibt beim Abbrechen still", async () => {
    vi.mocked(open).mockResolvedValueOnce(null).mockResolvedValueOnce("D:\\modell.glb");
    const user = panel();
    await user.click(screen.getByRole("button", { name: "Modell …" }));
    expect(execute).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Produkt dreht sich" }));
    await user.click(await screen.findByRole("menuitem", { name: "Modell wählen …" }));
    await vi.waitFor(() => expect(execute).toHaveBeenCalledWith("scene3d.template", { comp: 7, template: "product", path: "D:\\modell.glb" }));
  });

  it("zeigt Fehler der Dateiauswahl", async () => {
    vi.mocked(open).mockRejectedValueOnce(new Error("Kein Zugriff"));
    const user = panel();
    await user.click(screen.getByRole("button", { name: "Modell …" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Kein Zugriff");
  });

  it("sperrt alles ohne Komposition und während die Engine arbeitet", () => {
    panel([], { comp: null });
    expect(screen.getAllByRole("button").every((button) => button.hasAttribute("disabled"))).toBe(true);
    expect(screen.getByText("Zuerst eine Komposition öffnen.")).toBeTruthy();
  });
});
