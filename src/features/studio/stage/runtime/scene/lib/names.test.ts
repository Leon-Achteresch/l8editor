import { describe, expect, it } from "vitest";
import { materials } from "../../kit/lib/materials";
import { mergeLook, presetLook } from "../../render/lib/look";
import type { Look } from "../../render/types/look";
import { pick, strictNames, withDefaults } from "./names";

describe("forgiving names", () => {
  it("lists what exists when a name is wrong", async () => {
    const kit = strictNames({ text: 1, phone: 2 }, "kit");
    expect(() => (kit as Record<string, unknown>).fon).toThrow("kit.fon gibt es nicht. Vorhanden: text, phone.");
    await expect(Promise.resolve(kit)).resolves.toBe(kit);
    expect(() => withDefaults("kit.text", { size: 1 }, { siz: 2 })).toThrow("kit.text kennt \"siz\" nicht. Vorhanden: size.");
    expect(withDefaults("kit.text", { size: 1 }, { size: undefined })).toEqual({ size: 1 });
    expect(() => pick("Die Stimmung", { warm: 1 }, "kalt")).toThrow("Vorhanden: warm");
  });

  it("checks looks", () => {
    const studio = presetLook("studio");
    expect(mergeLook(studio, { environment: "night" }).keyColor).toBe(presetLook("night").keyColor);
    expect(mergeLook(studio, { environment: "night", bloom: 1 }).bloom).toBe(1);
    expect(mergeLook(mergeLook(studio, { grain: 0 }), { bloom: 1 }).grain).toBe(0);
    expect(() => mergeLook(studio, { environment: "mond" as "night" })).toThrow("Vorhanden: studio, white, soft, daylight, sunset, night");
    expect(() => mergeLook(studio, { aperture: 5 })).toThrow("aperture braucht eine Zahl von 0 bis 1");
    expect(() => mergeLook(studio, { blend: 1 } as Partial<Look>)).toThrow("kennt \"blend\" nicht");
    expect(() => mergeLook(studio, { background: "#12" })).toThrow("Farbe");
  });

  it("checks materials", () => {
    expect(materials.gold({ roughness: 0.5 }).roughness).toBe(0.5);
    expect(materials.satin({ opacity: 0.5 }).transparent).toBe(true);
    expect(() => materials.satin({ colour: "#fff" } as object)).toThrow("kit.material.satin kennt \"colour\" nicht");
    expect(() => (materials as Record<string, unknown>).marmor).toThrow("Vorhanden: clay");
  });
});
