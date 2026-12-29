import { beforeEach, expect, it, vi } from "vitest";
import { message } from "@tauri-apps/plugin-dialog";
import { engineCall } from "../../lib/engine";
import { confirmReplacement } from "./confirm-replacement";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn() }));
vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));

beforeEach(() => { vi.mocked(message).mockReset(); });

it("asks nothing when no file is in the way", async () => {
  vi.mocked(engineCall).mockResolvedValue({ count: 0, paths: [] });
  expect(await confirmReplacement({ comp: 1 })).toBe(true);
  expect(engineCall).toHaveBeenCalledWith("l8.existingOutputs", { comp: 1 });
  expect(message).not.toHaveBeenCalled();
});

it.each([["Ersetzen", true], ["Abbrechen", false], ["Cancel", false]])("names the file and follows the answer %s", async (answer, replaces) => {
  vi.mocked(engineCall).mockResolvedValue({ count: 1, paths: ["C:\\Videos\\Urlaub.mp4"] });
  vi.mocked(message).mockResolvedValue(answer);
  expect(await confirmReplacement({})).toBe(replaces);
  expect(message).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("„Urlaub.mp4“ gibt es schon."), expect.objectContaining({ buttons: { ok: "Ersetzen", cancel: "Abbrechen" } }));
});

it("shortens a long list of frames", async () => {
  vi.mocked(engineCall).mockResolvedValue({ count: 50, paths: ["/out/a_00000.png", "/out/a_00001.png"] });
  vi.mocked(message).mockResolvedValue("Ersetzen");
  await confirmReplacement({});
  expect(vi.mocked(message).mock.lastCall?.[0]).toMatch(/^50 Dateien gibt es schon\.[^]*a_00000\.png\na_00001\.png\nund 48 weitere$/);
});
