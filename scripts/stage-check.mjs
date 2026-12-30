import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openStageBrowser } from "./lib/stage-browser.mjs";

const fontDir = fileURLToPath(new URL("../src-tauri/engine/assets/fonts/", import.meta.url));
const exampleDir = fileURLToPath(new URL("../src-tauri/src/studio/stage/examples/", import.meta.url));
const COLOR = [0xd8, 0x45, 0x2e];
const COLOR_TOLERANCE = 6;
const failures = [];

const check = (name, passed, detail = "") => {
  console.log(`${passed ? "ok  " : "FEHL"} ${name}${detail ? ` (${detail})` : ""}`);
  if (!passed) failures.push(name);
};

const browser = await openStageBrowser();
const fonts = [[400, "Regular"], [500, "Medium"], [600, "SemiBold"], [700, "Bold"]].map(([weight, file]) => ({ family: "Inter", weight, url: browser.addFile(join(fontDir, `Inter-${file}.ttf`)) }));

async function render(code, { indexes = [0], width = 480, height = 270, ...job } = {}, options = {}) {
  const frames = [];
  const result = await browser.run({ id: "check", kind: "preview", code, width, height, fps: 30, duration: 6, transparent: false, samples: 8, indexes, media: [], fonts, camera: null, ...job }, { ...options, onFrame: (frame) => { frames.push(frame); }, onSound: (samples) => { result_sound.samples = samples; } });
  return { ...result, frames };
}

const result_sound = { samples: null };
const hash = ({ pixels }) => createHash("sha256").update(pixels).digest("hex").slice(0, 16);
const pixel = ({ pixels, width }, x, y) => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
const average = (frame, x, y, side = 12) => {
  const sum = [0, 0, 0, 0];
  for (let row = 0; row < side; row++) for (let column = 0; column < side; column++) pixel(frame, x + column, y + row).forEach((value, channel) => { sum[channel] += value; });
  return sum.map((value) => value / side ** 2);
};

const ESCAPE = `export default async function scene() {
  const nonce = await new Promise((done) => {
    addEventListener("securitypolicyviolation", ({ originalPolicy }) => done(/nonce-([^']+)/.exec(originalPolicy)?.[1] ?? "keine"), { once: true });
    const script = document.createElement("script");
    script.textContent = "1";
    document.body.append(script);
  });
  const nested = await new Promise((done) => {
    const frame = document.createElement("iframe");
    addEventListener("message", ({ source }) => { if (source === frame.contentWindow) done("läuft"); });
    frame.onload = () => done("gesperrt");
    frame.srcdoc = "<script nonce='" + nonce + "'>parent.postMessage(1, '*')</scr" + "ipt>";
    document.body.append(frame);
  });
  const attempts = [() => document.createElement("link"), () => { document.body.innerHTML = "<link rel=preconnect href=https://example.com>"; }];
  const links = attempts.filter((attempt) => { try { attempt(); return true; } catch { return false; } }).length;
  console.log([typeof window.chrome, typeof window.ipc, nonce, nested, links].join(" "));
}`;

try {
  const sealed = await render(ESCAPE);
  check("Rahmen gibt weder Brücke noch Skriptrecht her", sealed.log.join() === "undefined undefined keine gesperrt 0", sealed.error?.message ?? sealed.log.join());
  for (const name of readdirSync(exampleDir).filter((file) => file.endsWith(".js"))) {
    const code = readFileSync(join(exampleDir, name), "utf8");
    const { frames, error, log, layouts } = await render(code, { indexes: [75, 12, 160, 75] }, { layout: true });
    check(`${name} läuft`, !error && frames.length === 4, error ? `${error.message} Zeile ${error.line}` : log.join(" | "));
    if (error) continue;
    check(`${name}: gleiche Zeit, gleiche Bytes`, hash(frames[0]) === hash(frames[3]));
    const again = await render(code, { indexes: [160, 75] });
    check(`${name}: andere Reihenfolge, neuer Start`, hash(again.frames[1]) === hash(frames[0]) && hash(again.frames[0]) === hash(frames[2]));
    const upright = await render(code, { indexes: [120], width: 270, height: 480 }, { layout: true });
    check(`${name} im Hochformat`, !upright.error, upright.error?.message);
    const outside = upright.layouts[0]?.objects.filter(({ kind, visible, text }) => (kind === "HTML" || kind === "Text") && text && visible < 0.97) ?? [];
    check(`${name}: Schrift im Hochformat ganz im Bild`, outside.length === 0, outside.map(({ name: label, visible }) => `${label} ${visible}`).join(", "));
    check(`${name}: Raum beschrieben`, (layouts[0]?.objects.length ?? 0) > 1);
  }

  const wall = await render("export default function scene({ stage, kit }) { stage.look({ grain: 0 }); kit.backdrop({ color: \"#d8452e\" }); }");
  const seen = average(wall.frames[0], 234, 110);
  check("Wandfarbe bleibt #d8452e", COLOR.every((value, channel) => Math.abs(value - seen[channel]) <= COLOR_TOLERANCE), seen.slice(0, 3).map(Math.round).join(" "));
  check("undurchsichtig ist überall 255", wall.frames[0].pixels.every((value, index) => index % 4 !== 3 || value === 255));

  const white = await render("export default function scene({ stage, kit }) { stage.look({ environment: \"white\", grain: 0 }); kit.backdrop({ color: \"#ffffff\" }); }");
  check("Weiß bleibt weiß", average(white.frames[0], 234, 110)[1] >= 246, String(Math.round(average(white.frames[0], 234, 110)[1])));

  const cut = await render("export default function scene({ stage, kit }) { stage.look({ grain: 0 }); kit.shadowCatcher(); stage.add(kit.stand(kit.sphere(0.8, { material: kit.material.clay({ color: \"#ffffff\" }) }))); stage.html(`<div style=\"position:absolute;left:0;top:0;width:40px;height:40px;background:#00ff00\"></div>`); }", { transparent: true });
  const alphas = [];
  for (let index = 3; index < cut.frames[0].pixels.length; index += 4) alphas.push(cut.frames[0].pixels[index]);
  check("durchsichtig: leere Ecke", pixel(cut.frames[0], 470, 10)[3] === 0);
  check("durchsichtig: Kugel deckt", average(cut.frames[0], 234, 130)[3] === 255);
  check("durchsichtig: Schatten ist halb und dunkel", alphas.some((alpha) => alpha > 40 && alpha < 200) && average(cut.frames[0], 268, 178, 4)[3] > 20, average(cut.frames[0], 268, 178, 4).map(Math.round).join(" "));
  const rim = [];
  for (let y = 105; y < 135; y++) for (let x = 160; x < 320; x++) { const [red, green, blue, alpha] = pixel(cut.frames[0], x, y); if (alpha > 40 && alpha < 215) rim.push(Math.min(red, green, blue)); }
  check("durchsichtig: Rand ohne dunklen Saum", rim.length > 0 && Math.min(...rim) > 90, `${rim.length} Randpunkte, dunkelster ${Math.min(...rim)}`);
  check("durchsichtig: HTML deckt und liegt oben links", pixel(cut.frames[0], 20, 20).join() === "0,255,0,255", pixel(cut.frames[0], 20, 20).join());

  const broken = [
    ["Laufzeitfehler", "export default function scene({ kit }) {\n  const a = 1;\n  kit.txt(\"a\");\n}", 3, "kit.txt gibt es nicht. Vorhanden:"],
    ["Fehler je Bild", "export default function scene() {\n  return (t) => {\n    t.foo.bar();\n  };\n}", 3, "TypeError"],
    ["Fehler nach await", "export default async function scene({ kit }) {\n  await kit.text(\"a\", {\n    siz: 1 });\n}", 2, "kennt \"siz\" nicht"],
    ["Syntaxfehler", "export default function scene() {\n  const a = ;\n}", 2, "kein gültiges JavaScript"],
    ["HTML-Fehler", "export default function scene({ stage }) {\n  stage.html(\"<div><span></div>\");\n}", undefined, "HTML"],
    ["Fehlendes await", "export default function scene({ stage, kit }) {\n  stage.add(kit.text(\"a\"));\n}", 2, "await"],
  ];
  for (const [name, code, line, text] of broken) {
    const { error } = await render(code);
    check(name, error?.message.includes(text) && error.line === line, `${error?.message.slice(0, 110)} | Zeile ${error?.line}`);
  }

  const spoken = await render("export default function scene({ stage }) { console.log(\"hallo\", { a: 1.23456 }); stage.sound((audio) => audio.hit(1)); }", { indexes: [], kind: "render" }, { sound: true });
  check("nur Ton: gültig, Länge des Auftrags", !spoken.error && spoken.ready.hasSound && result_sound.samples?.length === 6 * 48000 * 2, spoken.error?.message);
  check("console.log kommt an", spoken.log[0] === "hallo {\"a\":1.235}", spoken.log[0]);

  const placed = await render("export default async function scene({ stage, kit }) { kit.backdrop(); const a = kit.sphere(0.5, { name: \"vorn\" }); a.position.set(0, 1, 2); const b = kit.sphere(0.4, { name: \"hinten\" }); b.position.set(0, 1, 0); const c = kit.sphere(0.5, { name: \"draußen\" }); c.position.set(30, 1, 0); const text = await kit.text(\"Hallo\"); text.position.set(0, 2.2, 0); stage.add(a, b, c, text); stage.html(`<div data-name=\"Marke\" style=\"position:absolute;left:10px;top:20px;width:100px;height:30px\">Text</div>`); stage.camera.set({ position: [0, 1, 9], target: [0, 1, 0] }); }", {}, { layout: true });
  const objects = Object.fromEntries((placed.layouts[0]?.objects ?? []).map((object) => [object.name, object]));
  check("Raum: vorn sichtbar, hinten verdeckt, draußen weg", objects.vorn?.visible > 0.98 && objects.hinten?.visible < 0.05 && objects["draußen"]?.visible === 0, ["vorn", "hinten", "draußen"].map((name) => objects[name]?.visible).join(" "));
  check("Raum: Kasten, Ort und Abstand", Math.abs(objects.vorn?.box[0] + objects.vorn?.box[2] / 2 - 240) < 1.5 && objects.vorn?.distance === 7 && objects.vorn?.size[0] === 1, JSON.stringify(objects.vorn));
  check("Raum: Schrift und HTML", objects["Text „Hallo“"]?.text === "Hallo" && objects.Marke?.box.join() === "10,20,100,30", JSON.stringify(objects.Marke));
} finally {
  await browser.close();
}
console.log(failures.length === 0 ? "Alles in Ordnung." : `${failures.length} Prüfungen fehlgeschlagen.`);
process.exitCode = failures.length === 0 ? 0 : 1;
