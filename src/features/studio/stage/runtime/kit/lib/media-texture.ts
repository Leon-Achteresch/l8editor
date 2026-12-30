import * as THREE from "three";
import type { StageMedia } from "../../../types/stage-messages";
import type { KitContext } from "../types/kit-context";

const ANISOTROPY = 8;
const VIDEO_SIDE = 1280;

export interface MediaTexture {
  texture: THREE.Texture;
  width: number;
  height: number;
}

export interface VideoClock {
  from: number;
  speed: number;
  loop: boolean;
}

async function loadBitmap(url: string, name: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Das Medium "${name}" lässt sich nicht laden (${response.status}).`);
  return createImageBitmap(await response.blob(), { imageOrientation: "flipY", premultiplyAlpha: "none" });
}

async function loadSvg(url: string, name: string, side: number): Promise<HTMLCanvasElement> {
  const text = await (await fetch(url)).text();
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  await image.decode().catch(() => { throw new Error(`Das SVG "${name}" lässt sich nicht zeichnen.`); });
  const scale = side / Math.max(image.naturalWidth || 1, image.naturalHeight || 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((image.naturalWidth || 1) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || 1) * scale));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function finishTexture(texture: THREE.Texture): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}

export function checkMedia(label: string, media: unknown, kinds: StageMedia["kind"][]): StageMedia {
  const found = media as StageMedia | undefined;
  if (!found || typeof found !== "object" || !("url" in found)) throw new Error(`${label} braucht ein Medium aus media, etwa media.logo. Medien über das Feld media anfordern.`);
  if (kinds.includes(found.kind)) return found;
  throw new Error(`${label} kann "${found.name}" nicht zeigen: Es ist ${found.kind}, gebraucht wird ${kinds.join(" oder ")}.`);
}

function videoTexture(context: KitContext, media: StageMedia, { from, speed, loop }: VideoClock): MediaTexture {
  const texture = finishTexture(new THREE.Texture());
  texture.flipY = false;
  const width = Math.min(VIDEO_SIDE, media.width || VIDEO_SIDE);
  let shown = -1;
  context.live.push({
    async prepare(time) {
      const wanted = from + Math.max(0, time) * speed;
      const last = Math.max(0, media.duration - 0.04);
      const at = Math.round((loop && media.duration > 0 ? wanted % media.duration : media.duration > 0 ? Math.min(wanted, last) : wanted) * 1000) / 1000;
      if (at === shown) return;
      const bitmap = await loadBitmap(`${media.url}?t=${at}&w=${width}`, media.name);
      (texture.image as ImageBitmap | undefined)?.close?.();
      texture.dispose();
      texture.image = bitmap;
      texture.needsUpdate = true;
      shown = at;
    },
  });
  return { texture, width: media.width || 16, height: media.height || 9 };
}

export async function mediaTexture(context: KitContext, media: StageMedia, clock: VideoClock = { from: 0, speed: 1, loop: false }): Promise<MediaTexture> {
  if (media.kind === "video") return videoTexture(context, media, clock);
  if (media.kind === "svg") {
    const canvas = await loadSvg(media.url, media.name, 2048);
    return { texture: finishTexture(new THREE.CanvasTexture(canvas)), width: canvas.width, height: canvas.height };
  }
  if (media.kind !== "image") throw new Error(`"${media.name}" ist ein 3D-Modell. Dafür gibt es kit.model.`);
  const bitmap = await loadBitmap(media.url, media.name);
  const texture = finishTexture(new THREE.Texture(bitmap));
  texture.flipY = false;
  return { texture, width: bitmap.width, height: bitmap.height };
}
