import type { PropertyGroup, PropertyKey } from "@/editor/inspector/types/properties";
import type { GuideWorld } from "../types/guide-run";

const PATHS = { position: "transform/position", scale: "transform/scale", rotation: "transform/rotation", opacity: "transform/opacity" };
const RESTING = { position: [960, 540, 0], scale: [100, 100, 100], rotation: 0, opacity: 100 };

export const TITLE = 7;
export const BACKGROUND = 3;

export function key(time: number, value: unknown): PropertyKey {
  return { time, value, in: "Linear", out: "Linear" };
}

export function tree({ keys = {}, values = {}, text = "Hallo", effects = [] }: {
  keys?: Partial<Record<keyof typeof PATHS, PropertyKey[]>>;
  values?: Partial<Record<keyof typeof PATHS, unknown>>;
  text?: string;
  effects?: string[];
} = {}): PropertyGroup {
  const names: (keyof typeof PATHS)[] = ["position", "scale", "rotation", "opacity"];
  return { path: "", uid: 0, name: "", children: [
    { path: "text", uid: 1, name: "Text", children: [{ path: "text/sourceText", uid: 2, name: "Textinhalt", type: "text", value: text, keys: [] }] },
    { path: "transform", uid: 3, name: "Transformieren", children: names.map((name, index) => ({
      path: PATHS[name], uid: 10 + index, name, type: name === "position" || name === "scale" ? "vec3" : "scalar", value: values[name] ?? RESTING[name], keys: keys[name] ?? [],
    })) },
    { path: "effects", uid: 4, name: "Effekte", children: effects.map((name, index) => ({ path: `effects/#${index + 1}`, uid: 30 + index, name, children: [] })) },
  ] };
}

export function layer(id: number, name: string, type: string, timing = {}) {
  return { id, name, type, in: 0, out: 5, start: 0, stretch: 100, ...timing };
}

export function world(changes: Partial<GuideWorld> = {}): GuideWorld {
  return {
    epoch: 1, time: 0, selected: [TITLE], tree: tree(), playing: false, exporting: false, opened: null, comps: [1],
    comp: { id: 1, name: "Main", width: 1920, height: 1080, duration: 5, frameRate: 30, layers: [layer(TITLE, "Titel", "Text"), layer(BACKGROUND, "Hintergrund", "Solid")] },
    ...changes,
  };
}
