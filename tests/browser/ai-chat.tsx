import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AiChatPanel } from "../../src/features/ai-chat/AiChatPanel";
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
const DRAFT: ChatMessage = { role: "assistant", content: [{ type: "tool_use", id: "draft", name: "draft_issue", input: { kind: "bug", title: "Timeline: Zoom springt beim Scrollen zurück", body: "### Beschreibung\nDer Zoom springt zurück.\n\n### Schritte\n1. Timeline öffnen\n2. Mit dem Mausrad zoomen\n\n### Erwartet\nDer Zoom bleibt." } }] };
const TRANSCRIPTS: Record<string, ChatMessage[]> = {
  chat: [ask("Lass den Titel von links reinfliegen und am Ende ausblenden."), ...STEPS, say(LONG), ask("Danke!"), say("Gern.")],
  draft: [ask("Der Zoom in der Timeline springt zurück."), DRAFT],
};
const PROFILES = [
  ["codex", "ChatGPT (über Codex)", "default"], ["claude", "Claude (über Claude Code)", "default"], ["anthropic", "Anthropic (API-Key)", "claude-sonnet-5-5"],
  ["ollama", "Ollama", null], ["lmstudio", "LM Studio", null], ["custom", "Eigener Endpunkt", null],
].map(([id, label, defaultModel]) => ({ id, label, defaultModel, needsKey: id === "anthropic", ready: id !== "custom" && id !== "anthropic", baseUrl: null }));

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
Object.defineProperty(window, "__TAURI_INTERNALS__", { value: { transformCallback: () => 0, invoke: async (command: string, args: Record<string, never>) => {
  if (command === "ai_agent") return answer(args.onEvent);
  if (command === "ai_profiles") return PROFILES;
  if (command === "ai_models") return ["default", "sonnet", "opus", "haiku"];
  if (command === "ai_cli_status") return state === "setup" ? { ready: false, hint: "Installiere Codex von OpenAI und melde dich darin mit deinem ChatGPT-Konto an." } : { ready: true, hint: null };
  if (command === "ai_transcript_load") return TRANSCRIPTS[state] ? { messages: TRANSCRIPTS[state], pendingResults: [], local: false } : null;
  if (command === "ai_key_status") return { set: false, last4: null };
  if (command === "license_status") return { state: "trial", daysLeft: 14 };
  return null;
} }, configurable: true });
useProjectStore.setState({ path: "/synthetisch.ecproj", epoch: 1 });

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><div className="app-shell"><div className="app-frame" style={{ paddingTop: 44 }}>
  <main className="app-workspace-shell" style={{ padding: 24 }}><h1>l8editor · KI-Chat</h1><p>Synthetische UI-Testdaten · keine KI-Anfrage</p></main>
  <AiChatPanel open onClose={() => {}} />
</div></div></QueryClientProvider></MotionProvider>);
