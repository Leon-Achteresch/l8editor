import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_UI_PREFERENCES, useUiStore } from "./ui-store";

beforeEach(() => useUiStore.setState(DEFAULT_UI_PREFERENCES));

describe("UI preferences persistence", () => {
  it("persists preferences and restores them without replacing actions", async () => {
    useUiStore.getState().setTheme("dark");
    const saved = localStorage.getItem("l8editor:ui");
    expect(JSON.parse(saved!).state).toEqual({ ...DEFAULT_UI_PREFERENCES, theme: "dark" });

    useUiStore.setState({ theme: "light" });
    localStorage.setItem("l8editor:ui", saved!);
    await useUiStore.persist.rehydrate();
    expect(useUiStore.getState().theme).toBe("dark");
    useUiStore.getState().setTheme("system");
    expect(useUiStore.getState().theme).toBe("system");
  });

  it("ignores invalid stored preferences", async () => {
    localStorage.setItem("l8editor:ui", JSON.stringify({ state: { theme: "invalid" }, version: 1 }));
    await useUiStore.persist.rehydrate();
    expect(useUiStore.getState().theme).toBe("system");
  });

  it("keeps valid values next to values outside the limits", async () => {
    localStorage.setItem("l8editor:ui", JSON.stringify({ state: { theme: "dark", scale: 900, density: 3, motion: "reduced" }, version: 1 }));
    await useUiStore.persist.rehydrate();
    expect(useUiStore.getState()).toMatchObject({ theme: "dark", scale: 100, density: "compact", motion: "reduced" });
  });

  it("survives malformed JSON", async () => {
    localStorage.setItem("l8editor:ui", "{broken");
    await useUiStore.persist.rehydrate();
    expect(useUiStore.getState().theme).toBe("system");
  });
});
