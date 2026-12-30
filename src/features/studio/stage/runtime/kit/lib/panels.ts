import * as THREE from "three";
import type { Markup } from "../../html/types/html-surface";
import { withDefaults } from "../../scene/lib/names";
import type { BrowserOptions, CardOptions, ScreenSource } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { describe } from "./describe";
import { materials } from "./materials";
import { createMesh } from "./mesh";
import { readableText, screenMaterial, screenPicture } from "./screens";
import { flatPanel, slab } from "./shapes";

const PIXELS_PER_UNIT = 320;
const BROWSER_WIDTH = 1280;
const SELF_LIGHT = 0.3;
const DOTS = ["#ff5f57", "#febc2e", "#28c840"];

const escapeText = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function createPanels(context: KitContext) {
  function card(options?: CardOptions): THREE.Group {
    const { html, width, height, radius, depth, color, name } = withDefaults("kit.card", { html: undefined as Markup | undefined, width: 3, height: 2, radius: 0.18, depth: 0.06, color: "#ffffff", name: "Karte" }, options);
    const read = typeof html === "function" ? html : () => html ?? "";
    const surface = html === undefined ? null : context.createSurface("kit.card", width * PIXELS_PER_UNIT, height * PIXELS_PER_UNIT, (time) => `<div style="position:absolute;inset:0;background:${color}">${read(time)}</div>`);
    const group = describe(new THREE.Group(), "Karte", name, surface ? readableText(surface.markup(1e3)).slice(0, 160) : undefined);
    group.add(createMesh(slab(width, height, depth, radius, Math.min(0.02, depth / 3)), materials.satin({ color, roughness: 0.45, clearcoat: 0.2 })));
    if (surface) {
      const paper = materials.satin({ color: new THREE.Color().setScalar(1 - SELF_LIGHT), map: surface.texture, emissive: "#ffffff", emissiveMap: surface.texture, emissiveIntensity: SELF_LIGHT, roughness: 0.5, clearcoat: 0.15 });
      const face = createMesh(flatPanel(width - 0.012, height - 0.012, radius - 0.006), paper, { cast: false });
      face.position.z = depth / 2 + 0.002;
      group.add(face);
    }
    return group;
  }

  async function browser(options?: BrowserOptions): Promise<THREE.Group> {
    const { screen, width, height, title, dark, name } = withDefaults("kit.browser", { screen: undefined as ScreenSource | undefined, width: 5, height: 3.1, title: "", dark: false, name: "Browserfenster" }, options);
    const depth = width * 0.012;
    const radius = width * 0.022;
    const bar = width * 0.045;
    const scale = BROWSER_WIDTH / width;
    const tone = dark ? { shell: "#1c1f26", line: "#2a2e38", text: "#c9ceda" } : { shell: "#eef0f4", line: "#ffffff", text: "#525a6b" };
    const picture = await screenPicture(context, "kit.browser", screen, BROWSER_WIDTH, Math.round((height - bar) * scale));
    const group = describe(new THREE.Group(), "Browserfenster", name, picture.text);
    const dots = DOTS.map((color) => `<i style="width:13px;height:13px;border-radius:50%;background:${color}"></i>`).join("");
    const head = context.createSurface("kit.browser", BROWSER_WIDTH, Math.round(bar * scale), `<div style="position:absolute;inset:0;background:${tone.shell};display:flex;align-items:center;gap:9px;padding:0 22px">${dots}<div style="margin:0 auto;width:46%;height:34px;border-radius:10px;background:${tone.line};color:${tone.text};font-size:17px;font-weight:500;display:flex;align-items:center;justify-content:center">${escapeText(title)}</div><i style="width:57px"></i></div>`);
    const shell = createMesh(slab(width, height, depth, radius, depth * 0.3), materials.satin({ color: tone.shell, roughness: 0.4 }));
    const inner = new THREE.Shape();
    const [w, h, r] = [width * 0.996, height * 0.994, radius * 0.92];
    const cut = h / 2 - bar;
    inner.moveTo(-w / 2 + r, -h / 2);
    inner.lineTo(w / 2 - r, -h / 2);
    inner.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
    inner.lineTo(w / 2, cut);
    inner.lineTo(-w / 2, cut);
    inner.lineTo(-w / 2, -h / 2 + r);
    inner.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
    const page = new THREE.ShapeGeometry(inner, 16);
    const { position, uv } = page.attributes;
    for (let index = 0; index < position.count; index++) uv.setXY(index, position.getX(index) / w + 0.5, (position.getY(index) + h / 2) / (cut + h / 2));
    const face = createMesh(page, screenMaterial(picture.texture), { cast: false });
    face.position.z = depth / 2 + width * 0.0006;
    face.name = "Bildschirm";
    const strip = createMesh(new THREE.PlaneGeometry(width - radius * 2, bar * 0.9), screenMaterial(head.texture), { cast: false });
    strip.position.set(0, height / 2 - bar * 0.52, depth / 2 + width * 0.0006);
    group.add(shell, face, strip);
    return group;
  }

  return { card, browser };
}
