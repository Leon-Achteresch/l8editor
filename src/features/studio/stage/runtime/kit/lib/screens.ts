import * as THREE from "three";
import type { StageMedia } from "../../../types/stage-messages";
import type { HtmlSurface, Markup } from "../../html/types/html-surface";
import type { MaterialOptions, ScreenSource } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { materials } from "./materials";
import { mediaTexture } from "./media-texture";

const isSurface = (source: object): source is HtmlSurface => "markup" in source && "texture" in source;
const isMedia = (source: object): source is StageMedia => "url" in source && "kind" in source;

export interface ScreenPicture {
  texture: THREE.Texture | null;
  text?: string;
}

export function readableText(markup: string): string {
  return markup.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

export async function screenPicture(context: KitContext, label: string, source: ScreenSource | undefined, width: number, height: number): Promise<ScreenPicture> {
  if (source === undefined) return { texture: null };
  if (typeof source === "string" || typeof source === "function") {
    const surface = context.createSurface(label, width, height, source as Markup);
    return { texture: surface.texture, text: readableText(surface.markup(1e3)).slice(0, 160) };
  }
  if (source instanceof THREE.Texture) return { texture: source };
  if (isSurface(source)) return { texture: source.texture, text: readableText(source.markup(1e3)).slice(0, 160) };
  if (isMedia(source)) return { texture: (await mediaTexture(context, source)).texture };
  throw new Error(`${label}: screen braucht HTML, eine Funktion (t) => HTML, kit.screen(…) oder ein Bild oder Video aus media.`);
}

export function screenMaterial(texture: THREE.Texture | null, options: MaterialOptions = {}): THREE.MeshPhysicalMaterial {
  return materials.screen({ ...options, ...(texture ? { emissiveMap: texture } : { emissive: "#11141b" }) });
}
