import * as THREE from "three";
import type { HtmlSurface, Markup } from "../types/html-surface";
import type { FontLibrary } from "./font-library";
import { svgDocument, toXhtml } from "./markup";

const ANISOTROPY = 8;
const SVG_PREFIX = "data:image/svg+xml;charset=utf-8,";
const PARSER_COLUMN = /error on line \d+ at column (\d+):\s*/;
const EXCERPT = 60;
const PARSER_NOISE = /This page contains the following errors:|Below is a rendering of the page up to the first error\./g;

export interface HtmlSurfaceOptions {
  label: string;
  width: number;
  height: number;
  markup: Markup;
  overlay: boolean;
  fonts: FontLibrary;
  embed: (markup: string) => Promise<string>;
}

function explain(label: string, document: string, body: string): Error {
  const problem = new DOMParser().parseFromString(document, "image/svg+xml").querySelector("parsererror")?.textContent?.replace(PARSER_NOISE, "") ?? "";
  const column = Number(PARSER_COLUMN.exec(problem)?.[1] ?? 0);
  const place = column - document.lastIndexOf("\n", column) - document.indexOf(body);
  const near = column > 0 && !body.includes("\n") && place > 0 ? body.slice(Math.max(0, place - EXCERPT), place + 10) : "";
  const reason = problem.replace(PARSER_COLUMN, "").replace(/\{http[^}]*\}/g, "").trim() || "Jedes Element muss geschlossen sein, Attribute stehen in Anführungszeichen.";
  return new Error(`${label}: Das HTML lässt sich nicht zeichnen. ${reason}${near ? ` Bei: ${near}` : ""}`);
}

export function createHtmlSurface({ label, width, height, markup, overlay, fonts, embed }: HtmlSurfaceOptions): HtmlSurface {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Der Browser kann keine Fläche für HTML anlegen.");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = overlay ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.premultiplyAlpha = overlay;
  texture.generateMipmaps = !overlay;
  texture.minFilter = overlay ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  texture.anisotropy = overlay ? 1 : ANISOTROPY;
  let drawn = "";

  const read = (time: number) => {
    const text = typeof markup === "function" ? markup(time) : markup;
    if (typeof text === "string") return text;
    throw new Error(`${label}: Die Funktion muss HTML als Text zurückgeben, bekommen: ${typeof text}.`);
  };

  return {
    texture,
    width,
    height,
    markup: read,
    async prepare(time, scale) {
      const text = read(time);
      const [pixelWidth, pixelHeight] = [Math.round(width * scale), Math.round(height * scale)];
      const key = `${pixelWidth}:${text}`;
      if (key === drawn) return;
      const image = new Image();
      if (text.trim()) {
        const body = await embed(toXhtml(text));
        const source = svgDocument(body, await fonts.css(text), width, height, scale);
        image.src = SVG_PREFIX + encodeURIComponent(source);
        await image.decode().catch(() => { throw explain(label, source, body); });
      }
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        texture.dispose();
      }
      context.clearRect(0, 0, pixelWidth, pixelHeight);
      if (text.trim()) context.drawImage(image, 0, 0, pixelWidth, pixelHeight);
      texture.needsUpdate = true;
      drawn = key;
    },
    dispose: () => texture.dispose(),
  };
}
