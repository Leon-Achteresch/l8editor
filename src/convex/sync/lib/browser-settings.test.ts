import { beforeEach, expect, it, vi } from "vitest";
import { restoreBrowserSettings, saveBrowserSettings } from "./browser-settings";
import { useUiStore } from "@/stores/ui-store";
const state = vi.hoisted(() => ({ content: null as string | null }));
vi.mock("./workspace-sync", () => ({
  saveWorkspaceDocument: async (_key: string, content: string) => { state.content = content; },
  readWorkspaceDocument: async () => state.content,
}));
beforeEach(() => { state.content = null; });
it("synchronizes only editor preferences and excludes session credentials", async () => {
  localStorage.setItem("l8editor:ui", JSON.stringify({ state: { theme: "dark" }, version: 1 }));
  localStorage.setItem("session-token", "private");
  localStorage.setItem("l8editor:layout-profiles", JSON.stringify({ version: 1, profiles: [] }));
  await saveBrowserSettings();
  expect(JSON.parse(state.content ?? "{}")).toEqual({ "l8editor:ui": localStorage.getItem("l8editor:ui") });
});
it("restores the theme through the existing store and ignores arbitrary storage keys", async () => {
  state.content = JSON.stringify({ "l8editor:ui": JSON.stringify({ state: { theme: "dark" }, version: 1 }), "session-token": "untrusted" });
  await restoreBrowserSettings();
  expect(useUiStore.getState().theme).toBe("dark");
  expect(localStorage.getItem("session-token")).toBeNull();
});

it("keeps delivery profiles local when saving or restoring browser preferences", async () => {
  localStorage.setItem("l8editor:delivery-profiles", "local-profile-data");
  await saveBrowserSettings();
  expect(JSON.parse(state.content ?? "{}")).not.toHaveProperty("l8editor:delivery-profiles");
  state.content=JSON.stringify({"l8editor:delivery-profiles":"remote-profile-data"});
  await restoreBrowserSettings();
  expect(localStorage.getItem("l8editor:delivery-profiles")).toBe("local-profile-data");
});

it("keeps labelled guide profiles local when saving or restoring browser preferences", async () => {
  localStorage.setItem("l8editor:guide-profiles", "local-guide-profile");
  await saveBrowserSettings();
  expect(JSON.parse(state.content ?? "{}")).not.toHaveProperty("l8editor:guide-profiles");
  state.content = JSON.stringify({ "l8editor:guide-profiles": "remote-profile" });
  await restoreBrowserSettings();
  expect(localStorage.getItem("l8editor:guide-profiles")).toBe("local-guide-profile");
});
