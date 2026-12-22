import { beforeEach, describe, expect, it } from "vitest";
import { useUiStore } from "./ui-store";

beforeEach(() => useUiStore.setState({ theme: "system" }));

describe("UI preferences persistence", () => {
  it("persists preferences and restores them without replacing actions", async () => {
    useUiStore.getState().setTheme("dark");
    const saved = localStorage.getItem("l8editor:ui");
    expect(JSON.parse(saved!).state).toEqual({ theme: "dark", explainTerms: true });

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

  it("survives malformed JSON", async () => {
    localStorage.setItem("l8editor:ui", "{broken");
    await useUiStore.persist.rehydrate();
    expect(useUiStore.getState().theme).toBe("system");
  });
});
