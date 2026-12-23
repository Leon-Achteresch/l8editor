import { beforeEach, expect, it, vi } from "vitest";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { announceFittedComp, fitEmptyCompMode } from "./fit-empty-comp";
import type { Snapshot } from "../types/editor";

const info = vi.hoisted(() => vi.fn());
vi.mock("@/lib/toast", () => ({ toast: { info } }));

const comp: NonNullable<Snapshot["comp"]> = { id: 1, name: "Hauptkomposition", width: 1920, height: 1080, duration: 5, frameRate: 30, layers: [] };
beforeEach(() => { info.mockReset(); useEditorSettings.getState().restore(["project"]); });

it("keeps a format chosen in the settings", () => {
  expect(fitEmptyCompMode(comp)).toBe("all");
  useEditorSettings.getState().change("project", { duration: 20 });
  expect(fitEmptyCompMode({ ...comp, duration: 20 })).toBe("all");
  useEditorSettings.getState().change("project", { width: 1080, height: 1920 });
  expect(fitEmptyCompMode({ ...comp, duration: 20, width: 1080, height: 1920 })).toBe("timing");
});

it("accepts a default length that was rounded to whole frames", () => {
  useEditorSettings.getState().change("project", { frameRate: 23.976, duration: 21 });
  expect(fitEmptyCompMode({ ...comp, frameRate: 24_000 / 1001, duration: 20.979 })).toBe("timing");
});

it("leaves a composition alone that was set up by hand or by a guest", () => {
  expect(fitEmptyCompMode(null)).toBeUndefined();
  for (const change of [{ width: 1080, height: 1920 }, { duration: 8 }, { frameRate: 25 }, { name: "Mein Reel" }]) expect(fitEmptyCompMode({ ...comp, ...change })).toBeUndefined();
});

it("says once what the first import set", () => {
  announceFittedComp(comp, { ...comp, width: 1080, height: 1920, frameRate: 29.97002997, duration: 32.5 });
  expect(info).toHaveBeenCalledExactlyOnceWith("An dein Video angepasst: 1080 × 1920, 29,97 fps, 32,5 s lang.");
  announceFittedComp(comp, { ...comp, duration: 9 });
  expect(info).toHaveBeenLastCalledWith("An dein Video angepasst: 9 s lang.");
});

it("stays quiet when nothing was fitted", () => {
  const layer = { id: 7, name: "Clip", type: "Footage", in: 0, out: 5, start: 0, stretch: 100 };
  announceFittedComp(null, comp);
  announceFittedComp(comp, { ...comp, layers: [layer] });
  announceFittedComp({ ...comp, layers: [layer] }, { ...comp, duration: 9 });
  announceFittedComp(comp, { ...comp, id: 2, duration: 9 });
  expect(info).not.toHaveBeenCalled();
});
