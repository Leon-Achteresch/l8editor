import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createBackground } from "./background";

describe("background", () => {
  it("frees gradients that are no longer in use and keeps the current ones", () => {
    const background = createBackground();
    const freed: string[] = [];
    const use = (top: string) => {
      const texture = background([top, "#000000"], false) as THREE.Texture;
      if (!texture.name) texture.addEventListener("dispose", () => freed.push(top));
      texture.name = top;
      return texture;
    };
    const first = use("#000001");
    ["#000002", "#000003", "#000004"].forEach(use);
    expect(use("#000001")).toBe(first);
    ["#000005", "#000006"].forEach(use);
    expect(freed).toEqual(["#000002", "#000003"]);
    expect(use("#000001")).toBe(first);
  });
});
