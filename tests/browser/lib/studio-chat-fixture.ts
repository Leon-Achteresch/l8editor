import type { ChatMessage, ContentBlock } from "../../../src/features/ai-chat/types/ai-chat";
import type { StudioContext } from "../../../src/features/studio/types/studio-context";
import type { StudioStyle } from "../../../src/features/studio/types/studio-style";
import type { StudioQueuedMessage, StudioThread } from "../../../src/features/studio/types/studio-thread";

const COLORS = [["#23395b", "#e4572e"], ["#1c2430", "#f4b740"], ["#3f6212", "#f6f2ea"], ["#7c66f0", "#fffaf0"]] as const;
export const PROJECT = "C:/Videos/L8 Studio/Herbst im Café/Herbst im Café.ecproj";

export function picture(words: string, tone = 0, width = 640, height = 360) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  const [ground, ink] = COLORS[tone % COLORS.length];
  if (pen) {
    pen.fillStyle = ground;
    pen.fillRect(0, 0, width, height);
    pen.fillStyle = ink;
    pen.beginPath();
    pen.arc(width * 0.82, height * 0.28, height * 0.13, 0, Math.PI * 2);
    pen.fill();
    pen.font = `bold ${Math.round(height / 6)}px sans-serif`;
    pen.fillText(words, width * 0.1, height * 0.62);
  }
  return canvas;
}

export function sheet() {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 690;
  const pen = canvas.getContext("2d");
  if (pen) for (let cell = 0; cell < 9; cell += 1) {
    const [x, y] = [cell % 3 * 402, Math.floor(cell / 3) * 232];
    pen.drawImage(picture(cell < 3 ? "Herbst" : cell < 6 ? "Zimt & Kaffee" : "Bis bald", cell < 3 ? 0 : cell < 6 ? 1 : 2), x, y, 396, 223);
    pen.fillStyle = "#fffaf0";
    pen.font = "20px sans-serif";
    pen.fillText(`${(cell * 1.7).toFixed(1)} s`, x + 10, y + 212);
  }
  return canvas.toDataURL("image/png").split(",")[1];
}

export const NO_CONTEXT: StudioContext = { media: [], notes: [], styles: [], layers: [], skills: [], fonts: [] };
const CONTEXT: StudioContext = {
  media: [{ item: 3, name: "theke-am-morgen.mp4", kind: "video", seconds: 18.4, width: 3840, height: 2160, audio: true }, { item: 4, name: "herbst-loop.mp3", kind: "audio", seconds: 94, width: null, height: null, audio: true }],
  notes: [], styles: [{ id: "warm", name: "Warm & ruhig", instructions: "…" }], layers: [],
};

export const say = (text: string): ChatMessage => ({ role: "assistant", content: [{ type: "text", text }] });
export const ask = (text: string, context: StudioContext | null = null): ChatMessage => ({ role: "user", content: [...(context ? [{ type: "text" as const, text: `Studio-Kontext:\n${JSON.stringify(context)}` }] : []), { type: "text", text }] });
export const call = (id: string, name: string, input: unknown): ChatMessage => ({ role: "assistant", content: [{ type: "tool_use", id, name, input }] });
export const result = (id: string, content = "{}", more: Partial<Extract<ContentBlock, { type: "tool_result" }>> = {}): ChatMessage => ({ role: "user", content: [{ type: "tool_result", tool_use_id: id, content, ...more }] });

const tasks = (states: readonly ("open" | "active" | "done")[]) => ({ tasks: ["Material ansehen", "Rohschnitt im Takt der Musik", "Titel und Untertitel", "Bild und Ton prüfen", "Exportieren"].map((title, index) => ({ title, state: states[index] })) });

export function workScript(): ChatMessage[] {
  return [
    say("Ich sehe mir zuerst das Material an und plane dann den Schnitt."),
    call("t1", "tasks", tasks(["active", "open", "open", "open", "open"])), result("t1"),
    call("a", "look", { item: 3 }), result("a", "{\"times\":[0,2,4]}", { image: sheet() }),
    call("b", "transcript", { item: 3 }), result("b"),
    call("t2", "tasks", tasks(["done", "active", "open", "open", "open"])), result("t2"),
    say("Die besten Stellen liegen am Anfang und kurz vor Schluss. Ich schneide auf den Takt."),
    call("c", "rough_cut", { ranges: [] }), result("c"),
    call("d", "command_batch", { steps: [{ id: "layer.newText" }, { id: "layer.setText" }, { id: "layer.timing" }, { id: "motion.apply" }, { id: "transition.apply" }] }), result("d"),
    call("e", "add_keyframe", { path: "transform/position" }), result("e", "Eigenschaft `transform/pos` gibt es auf dieser Ebene nicht.", { is_error: true }),
    call("t3", "tasks", tasks(["done", "done", "active", "open", "open"])), result("t3"),
    call("f", "captions", {}), result("f"),
  ];
}

export function finishedScript(): ChatMessage[] {
  return [
    ...workScript(),
    call("g", "check_video", {}), result("g"),
    call("h", "export_video", {}), result("h", JSON.stringify({ path: "C:/Videos/L8 Studio/Herbst im Café/Export/Herbst im Café.mp4", width: 1080, height: 1920, seconds: 21.4, bytes: 18_400_000 })),
    call("t4", "tasks", tasks(["done", "done", "done", "done", "done"])), result("t4"),
    say("Dein Video ist fertig: **21 Sekunden im Hochformat**, geschnitten auf den Takt der Musik.\n\n- Anfang: Theke im Morgenlicht, Titel „Herbst im Café“\n- Mitte: vier Schnitte auf die Schläge, Untertitel Wort für Wort\n- Ende: Logo und Öffnungszeiten\n\nSoll ich eine zweite Fassung in 16:9 anlegen?"),
  ];
}

export function studioThreadFixture(patch: Partial<StudioThread> = {}): StudioThread {
  const now = Date.now();
  const first = [ask("Mach aus dem Clip ein kurzes Reel fürs Café, im Takt der Musik.", CONTEXT), ...finishedScript()];
  const second = [ask("Der Titel soll größer und eine halbe Sekunde länger stehen bleiben.", { ...NO_CONTEXT, notes: [{ id: "n1", comp: 1, from: 0.5, to: 2.5, x: 540, y: 900, text: "Titel größer" }] }), call("i", "command_run", { command: "layer.setText" }), result("i"), call("j", "render_preview", {}), result("j"), say("Erledigt. Der Titel ist jetzt **20 % größer** und bleibt bis 3,0 s stehen.")];
  const image = (words: string, tone: number) => picture(words, tone, 320, 180).toDataURL("image/jpeg");
  return {
    id: "reel", project: PROJECT, title: "Reel fürs Café", createdAt: now - 900_000, updatedAt: now - 60_000, archived: false, unread: false, pinned: false, order: null, parent: null,
    transcript: { messages: [...first, ...second], pendingResults: [], local: false }, queue: [],
    versions: [{ id: "v1", number: 1, createdAt: now - 800_000, end: first.length, image: image("Herbst", 0) }, { id: "v2", number: 2, createdAt: now - 60_000, end: first.length + second.length, image: image("Herbst!", 0) }],
    answers: [{ end: first.length, startedAt: now - 1_000_000, workedUntil: now - 812_000, finishedAt: now - 800_000 }, { end: first.length + second.length, startedAt: now - 71_000, workedUntil: now - 62_000, finishedAt: now - 60_000 }],
    ...patch,
  };
}

export function longThread(messages: number): StudioThread {
  const all = Array.from({ length: Math.ceil(messages / 4) }, (_, index) => [
    ask(`Änderung ${index + 1}: Mach den Übergang an der Stelle weicher und den Text etwas kleiner.`), call(`s${index}`, "command_batch", { steps: [{ id: "transition.apply" }, { id: "layer.setText" }] }), result(`s${index}`),
    say(`Erledigt. Der **Übergang ${index + 1}** dauert jetzt 0,6 s.\n\n- Text auf 48 px\n- Kurve weich`),
  ]).flat();
  return studioThreadFixture({ transcript: { messages: all, pendingResults: [], local: false }, versions: [], answers: [] });
}

export function queued(id: string, text: string, patch: Partial<StudioQueuedMessage> = {}): StudioQueuedMessage {
  return { id, kind: "message", state: "planned", queuedAt: Date.now(), call: null, reference: null, text, context: NO_CONTEXT, images: [], files: [], plan: false, provider: null, ...patch };
}

export function questionScript(): ChatMessage[] {
  return [say("Bevor ich anfange, brauche ich zwei Angaben."), call("q", "ask_user", { questions: [
    { question: "Für welches Format soll ich bauen?", options: ["Hochformat 9:16", "Quer 16:9", "Quadrat 1:1"] },
    { question: "Was soll am Ende stehen?", options: ["Logo", "Öffnungszeiten", "Adresse", "Link zum Menü"], multiple: true },
  ] })];
}

export function planScript(): ChatMessage[] {
  return [
    call("x1", "command_run", { command: "property.set" }), result("x1", "Unbekannter Wert", { is_error: true }), call("x2", "command_run", { command: "layer.newNull" }), result("x2"), call("x3", "command_run", { command: "property.set" }), result("x3"),
    call("tp", "tasks", tasks(["done", "open", "open", "open", "open"])), result("tp"),
    say("**Plan für 15 Sekunden im Querformat**\n\n| Zeit | Bild | Text | Ton |\n|---|:---:|---|---|\n| 0–4 s | Theke im Morgenlicht, langsame Fahrt auf die Tasse zu | **Herbst im Café** | Musik setzt leise ein |\n| 4–9 s | Vier schnelle Schnitte auf den Takt | `Kürbis-Latte` | Schlag auf jeden Schnitt |\n| 9–15 s | Logo auf Creme | Täglich ab 8 Uhr | Musik klingt aus |\n\nSoll ich es so bauen?"),
  ];
}

export function studioStyles(): StudioStyle[] {
  const image = (words: string, tone: number) => picture(words, tone, 320, 180).toDataURL("image/jpeg");
  return [
    { id: "warm", name: "Warm & ruhig", description: "Cremige Farben, weiche Blenden, viel Luft", instructions: "Farben: Creme, Kastanie. Blenden 0,8 s.", builtin: true, image: image("Warm", 0) },
    { id: "neon", name: "Laute Titel", description: "Riesige Schrift, harte Schnitte, hoher Kontrast", instructions: "Schrift fett, Schnitte auf jeden Schlag.", builtin: true, image: image("LAUT", 3) },
    { id: "eigen", name: "Café-Reihe", description: "Look der ersten drei Reels", instructions: "Titel unten links, Logo am Ende.", builtin: false, image: null },
  ];
}
