import { beforeEach, expect, it, vi } from "vitest";

vi.mock("../EditorPanels", () => ({ EditorPanels: () => null }));
vi.mock("../EditorDialogs", () => ({ EditorDialogs: () => null }));

beforeEach(() => { vi.resetModules(); });

it.each([
  ["workspace", async () => (await import("./LazyEditorPanels")).LazyEditorPanels],
  ["dialogs", async () => (await import("./LazyEditorDialogs")).LazyEditorDialogs],
])("loads the German labels together with the %s", async (_part, load) => {
  const { propertyTexts } = await import("../inspector/lib/property-texts");
  const part = await load();
  expect(propertyTexts()).toBeNull();
  await part.preload();
  expect(propertyTexts()?.propertyLabel("transform/opacity", "Opacity")).toBe("Deckkraft");
});
