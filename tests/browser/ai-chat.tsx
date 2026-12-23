import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { recordError } from "../../src/features/errors/lib/error-log";
import { startReport } from "../../src/features/feedback/lib/start-report";
import { ChatDock } from "../../src/features/shell/chat-dock";
import type { AgentTurn, ChatMessage, TurnEvent } from "../../src/features/ai-chat/types/ai-chat";
import { MotionProvider } from "../../src/providers/motion-provider";
import { useProjectStore } from "../../src/stores/project-store";
import "../../src/App.css";
import "../../src/features/shell/app-shell.css";

const query = new URLSearchParams(location.search);
const state = query.get("state") ?? "empty";
document.documentElement.classList.toggle("dark", query.get("theme") === "dark");
document.documentElement.dataset.theme = query.get("theme") ?? "light";
localStorage.setItem("l8editor:ai-profile", query.get("profile") ?? "codex");

const PREVIEW = document.createElement("canvas");
PREVIEW.width = 320;
PREVIEW.height = 180;
const pen = PREVIEW.getContext("2d");
if (pen) {
  pen.fillStyle = "#1c2430";
  pen.fillRect(0, 0, 320, 180);
  pen.fillStyle = "#f4b740";
  pen.font = "bold 44px sans-serif";
  pen.fillText("Hallo", 96, 104);
}
const image = PREVIEW.toDataURL("image/png").split(",")[1];

function contactSheet(columns: number, rows: number) {
  const sheet = document.createElement("canvas");
  sheet.width = columns * 262 - 6;
  sheet.height = rows * 150 - 6;
  const brush = sheet.getContext("2d");
  if (brush) {
    brush.fillStyle = "#808080";
    brush.fillRect(0, 0, sheet.width, sheet.height);
    for (let cell = 0; cell < columns * rows; cell += 1) {
      const [left, top] = [cell % columns * 262, Math.floor(cell / columns) * 150];
      brush.fillStyle = ["#f4b740", "#23395b", "#e4572e"][cell % 3];
      brush.fillRect(left, top, 256, 144);
      brush.fillStyle = "#fffaf0";
      brush.beginPath();
      brush.arc(left + 40 + cell * 176 / (columns * rows), top + 72, 26, 0, Math.PI * 2);
      brush.fill();
    }
  }
  return { mediaType: "image/jpeg", data: sheet.toDataURL("image/jpeg").split(",")[1], width: sheet.width, height: sheet.height, times: Array.from({ length: columns * rows }, (_, cell) => cell), caption: "Kontaktbogen (zeilenweise von links oben)" };
}
const REFERENCE = {
  name: "Vorlage mit einem ziemlich langen Dateinamen für die Karte.mp4", width: 1920, height: 1080, duration: 300, start: 0, end: 60, still: false,
  profile: "Format: 1920×1080 quer, 30 Bilder/s, ausgewertet 0,0–42,5 s von 42,5 s\nSchnitt: keine harten Schnitte, alles läuft in einer Einstellung ineinander\nBewegung: lebhaft, 48 % der Zeit bewegt sich etwas\nEinzelanimationen: 31, typisch 0,60 s lang, dazwischen etwa 0,45 s Ruhe\nBeschleunigung (geschätzt): schnell los und weich aus (Ease Out) 64 %\nFarben (Anteil an der Fläche): #F4B740 41 %, #23395B 33 %, #E4572E 20 %; hell, hoher Kontrast, kräftige Farben",
  sheet: contactSheet(3, 3), detailedSheet: contactSheet(4, 4),
};
function analyze({ onProgress, start, end }: { onProgress: { onmessage: (share: number) => void }; start: number | null; end: number | null }) {
  if (state === "reference-error") return Promise.reject("Dieses Videoformat kann l8editor nicht lesen (cinepak).");
  onProgress.onmessage(0.42);
  return state === "reference-reading" ? new Promise(() => {}) : { ...REFERENCE, start: start ?? REFERENCE.start, end: end ?? REFERENCE.end };
}

const say = (text: string): ChatMessage => ({ role: "assistant", content: [{ type: "text", text }] });
const ask = (text: string): ChatMessage => ({ role: "user", content: [{ type: "text", text }] });
const step = (id: string, name: string, input: unknown, content = "{}", failed = false, picture?: string): ChatMessage[] => [
  { role: "assistant", content: [{ type: "tool_use", id, name, input }] },
  { role: "user", content: [{ type: "tool_result", tool_use_id: id, content, is_error: failed, image: picture }] },
];
const STEPS = [
  ...step("a", "get_comp", {}),
  ...step("b", "command_batch", { steps: [{ id: "layer.newText" }, { id: "layer.setText" }, { id: "layer.timing" }] }),
  ...step("c", "add_keyframe", { layer: 1, path: "transform/position" }, "Eigenschaft `transform/pos` gibt es auf dieser Ebene nicht.", true),
  ...step("d", "render_preview", {}, "{\"width\":768}", false, image),
];
const LONG = "Der Titel **fliegt von links rein** und bremst weich ab.\n\n### Was ich geändert habe\n\n1. Textebene `Titel` angelegt\n2. Position mit zwei Keyframes von 0 bis 0,8 s\n3. Deckkraft am Ende auf 0 %\n\n- Dauer: 0,8 s\n- Kurve: *weich*\n\n```json\n{ \"layer\": \"Titel\", \"path\": \"transform/position\" }\n```\n\n> Zum Ändern reicht „mach das langsamer“.";
const DRAFT: ChatMessage = { role: "assistant", content: [{ type: "tool_use", id: "draft", name: "draft_issue", input: { kind: "bug", title: "Timeline: Zoom springt beim Scrollen zurück", area: "Timeline", description: "Der Zoom springt beim Scrollen zurück.", steps: ["Timeline öffnen", "Mit dem Mausrad zoomen"], expected: "Der Zoom bleibt.", actual: "Die Ansicht springt an den Anfang." } }] };
const TRANSCRIPTS: Record<string, ChatMessage[]> = {
  chat: [ask("Lass den Titel von links reinfliegen und am Ende ausblenden."), ...STEPS, say(LONG), ask("Danke!"), say("Gern.")],
  draft: [ask("Der Zoom in der Timeline springt zurück."), DRAFT],
};
const PROFILES = [
  ["codex", "ChatGPT (über Codex)", "default"], ["claude", "Claude (über Claude Code)", "default"], ["anthropic", "Anthropic (API-Key)", "claude-sonnet-5-5"],
  ["ollama", "Ollama", null], ["lmstudio", "LM Studio", null], ["custom", "Eigener Endpunkt", null],
].filter(([id]) => id !== "claude" || query.has("claudecode")).map(([id, label, defaultModel]) => ({ id, label, defaultModel, needsKey: id === "anthropic", ready: id !== "custom" && id !== "anthropic", baseUrl: null }));

function answer(onEvent: { onmessage: (event: TurnEvent) => void }): Promise<AgentTurn> | AgentTurn {
  const done = { messages: [...STEPS, say(LONG)], pendingResults: [], undoable: true, projectEpoch: null, error: null };
  if (state === "error") return { ...done, messages: STEPS.slice(0, 4), error: "Codex hat keine Verbindung. Prüfe das Internet und versuche es erneut." };
  if (state === "stopped") return { ...done, messages: STEPS.slice(0, 4), error: "Anfrage abgebrochen." };
  if (state !== "running") return done;
  onEvent.onmessage({ type: "message", message: say("Ich sehe mir zuerst die Komposition an.") });
  for (const message of STEPS.slice(0, 3)) {
    const [block] = message.content;
    onEvent.onmessage(block.type === "tool_result" ? { type: "result", result: block } : { type: "message", message });
  }
  return new Promise(() => {});
}

Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", { value: { unregisterListener: () => {} }, configurable: true });
Object.defineProperty(window, "__TAURI_INTERNALS__", { value: { metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } }, transformCallback: () => 0, invoke: async (command: string, args: Record<string, never>) => {
  if (command === "plugin:dialog|open") return "/synthetisch.mp4";
  if (command === "reference_analyze") return analyze(args);
  if (command === "ai_agent") return answer(args.onEvent);
  if (command === "ai_profiles") return PROFILES;
  if (command === "ai_models") return ["default", "sonnet", "opus", "haiku"];
  if (command === "ai_cli_status") return state === "setup" ? { ready: false, hint: "Installiere Codex von OpenAI und melde dich darin mit deinem ChatGPT-Konto an." } : { ready: true, hint: null };
  if (command === "ai_transcript_load") return TRANSCRIPTS[state] ? { messages: TRANSCRIPTS[state], pendingResults: [], local: false } : null;
  if (command === "ai_key_status") return { set: false, last4: null };
  if (command === "license_status") return state === "locked" ? { state: "expired" } : { state: "trial", daysLeft: 14 };
  if (command === "feedback_facts") return { version: "1.5.0", system: "Windows 11, Build 26300 (x86_64)", webview: "143.0.3650.80", userName: "erika", crash: null, projectChecked: state !== "hanging", project: { width: 1920, height: 1080, frameRate: 29.97, seconds: 12.5, layers: 14, comps: 2 }, privateWords: ["Hochzeit Meier"] };
  if (command === "feedback_open_issues") return [{ number: 7, title: "Timeline: Zoom springt beim Scrollen an den Anfang", url: "https://github.com/Leon-Achteresch/l8editor/issues/7", body: "" }];
  if (command === "feedback_cli_ready") return true;
  if (command === "feedback_send") throw "Testseite: Es wird nichts gesendet.";
  return null;
} }, configurable: true });
useProjectStore.setState({ path: "/synthetisch.ecproj", epoch: 1 });

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><div className="app-shell"><div className="app-frame" style={{ paddingTop: 44 }}>
  <main className="app-workspace-shell" style={{ padding: 24 }}><h1>l8editor · KI-Chat</h1><p>Synthetische UI-Testdaten · keine KI-Anfrage</p></main>
  <ChatDock open onClose={() => {}} />
</div></div></QueryClientProvider></MotionProvider>);

const reported = "cannot read C:\\Users\\erika\\Videos\\Hochzeit Meier.mp4: Zugriff verweigert";
if (state === "draft") recordError(reported);
if (["report", "form", "locked", "hanging"].includes(state)) startReport({ error: reported, withoutAi: state === "form" || state === "hanging" });
