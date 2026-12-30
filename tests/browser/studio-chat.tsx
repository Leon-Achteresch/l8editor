import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AgentTurn, ChatMessage, TurnEvent } from "../../src/features/ai-chat/types/ai-chat";
import { StudioConversation } from "../../src/features/studio/chat/StudioConversation";
import { useStudioStore } from "../../src/features/studio/lib/studio-store";
import type { StudioThread } from "../../src/features/studio/types/studio-thread";
import { MotionProvider } from "../../src/providers/motion-provider";
import { useProjectStore } from "../../src/stores/project-store";
import { useUiStore } from "../../src/stores/ui-store";
import { finishedScript, longThread, planScript, PROJECT, questionScript, queued, studioStyles, studioThreadFixture, workScript } from "./lib/studio-chat-fixture";
import "../../src/App.css";
import "../../src/features/shell/app-shell.css";
import "../../src/editor/workspace-cascade.css";

const query = new URLSearchParams(location.search);
const state = query.get("state") ?? "empty";
const theme = query.get("theme") === "dark" ? "dark" : "light";
const pace = Number(query.get("pace") ?? 90);
document.documentElement.classList.toggle("dark", theme === "dark");
document.documentElement.dataset.theme = theme;
useUiStore.getState().change({ theme, motion: query.get("motion") === "reduced" ? "reduced" : "system" });
localStorage.clear();
localStorage.setItem("l8editor:ai-profile", query.get("profile") ?? "codex");
if (state !== "notice") localStorage.setItem("l8editor:ai-notices", JSON.stringify(["studio:codex", "studio:anthropic"]));

const listeners = new Map<number, (event: { payload: unknown }) => void>();
const confirmations: number[] = [];
const wait = (milliseconds: number) => new Promise((resolve) => { setTimeout(resolve, milliseconds); });
const SCRIPTS: Record<string, () => ChatMessage[]> = { running: workScript, queue: workScript, elsewhere: workScript, approval: workScript, question: questionScript, plan: planScript, limit: () => workScript().slice(0, 5), speech: () => workScript().slice(0, 5) };
const ERRORS: Record<string, string> = { limit: "Dein ChatGPT-Kontingent ist aufgebraucht.", login: "Melde dich bei Codex an: Öffne ein Terminal und führe „codex login“ aus." };
const HANGS = new Set(["running", "queue", "elsewhere", "approval"]);
let cancel = () => {};

async function answer({ onEvent }: { onEvent: { onmessage: (event: TurnEvent) => void } }): Promise<AgentTurn> {
  const script = (SCRIPTS[state] ?? finishedScript)();
  const stopped = new Promise<boolean>((resolve) => { cancel = () => resolve(true); });
  const done: ChatMessage[] = [];
  const turn = (error: string | null): AgentTurn => ({ messages: done, pendingResults: [], undoable: true, projectEpoch: 1, error });
  for (const message of script) {
    if (await Promise.race([stopped, wait(pace).then(() => false)])) return turn("Anfrage abgebrochen.");
    const [block] = message.content;
    if (block.type === "text") for (const word of block.text.split(/(?<= )/)) { onEvent.onmessage({ type: "text", text: word }); await wait(pace / 8); }
    onEvent.onmessage(block.type === "tool_result" ? { type: "result", result: block } : { type: "message", message });
    done.push(message);
  }
  if (state === "speech") {
    done.push({ role: "assistant", content: [{ type: "tool_use", id: "sp", name: "captions", input: {} }] }, { role: "user", content: [{ type: "tool_result", tool_use_id: "sp", content: "Es ist kein Sprachmodell geladen.", is_error: true }] }, { role: "assistant", content: [{ type: "text", text: "Für Untertitel fehlt mir noch das Sprachmodell. Lade es einmal, dann mache ich weiter." }] });
    return turn(null);
  }
  if (!HANGS.has(state)) return turn(ERRORS[state] ?? null);
  onEvent.onmessage({ type: "message", message: { role: "assistant", content: [{ type: "tool_use", id: "offen", name: state === "approval" ? "save_project" : "render_preview", input: {} }] } });
  if (state === "approval") for (const id of confirmations) listeners.get(id)?.({ payload: { id: "freigabe", tool: "command_batch", args: { steps: [{ id: "file.import", params: { path: "D:/Musik/herbst-loop.mp3" } }, { id: "speech.model.download", params: { id: "whisper-small" } }] }, expires_in_ms: 540_000 } });
  await stopped;
  return turn("Anfrage abgebrochen.");
}

const threads = new Map<string, StudioThread>();
const stored = state === "long" ? longThread(400) : state === "interrupted" ? studioThreadFixture({ queue: [queued("lief", "Mach den Titel größer", { state: "running" }), queued("danach", "Und exportiere es")] })
  : state === "local" ? studioThreadFixture({ transcript: { ...studioThreadFixture().transcript, local: true } }) : studioThreadFixture();
threads.set(stored.id, stored);
let speech = 0;
const profile = (id: string, label: string, defaultModel: string | null) => ({ id, label, defaultModel, needsKey: id === "anthropic", ready: id === "codex" || id === "ollama", baseUrl: id === "ollama" ? "http://localhost:11434/v1" : null });
const ENGINE: Record<string, (params: Record<string, unknown>) => unknown> = {
  "project.summary": () => ({ path: state === "gone" ? "C:/Anderes.ecproj" : useProjectStore.getState().path, dirty: false, activeComp: 1, items: [{ id: 1, name: "Hauptkomposition", type: "Composition" }, { id: 3, name: "theke-am-morgen.mp4", type: "Video", size: [3840, 2160], duration: 18.4 }, { id: 4, name: "herbst-loop.mp3", type: "Audio", duration: 94 }, { id: 5, name: "logo-café.png", type: "Image", size: [800, 800] }] }),
  "file.import": ({ paths }) => ({ comps: [], items: [], errors: [`${String(paths)}: I/O error (os error 2)`] }),
  "file.open": ({ path }) => { throw `cannot read ${String(path)}: Das System kann die angegebene Datei nicht finden. (os error 2)`; },
  "comp.info": () => ({ duration: 21, layers: [{ id: 1, name: "Titel" }, { id: 2, name: "Untertitel" }, { id: 3, name: "Theke am Morgen" }] }),
  "item.metadata": () => ({ item: { hasAudio: true } }),
  "file.saveAs": ({ path }) => { useProjectStore.getState().setProject(String(path), 2); return null; },
  "speech.models": () => { if (speech > 0 && speech < 1) speech = Math.min(1, speech + 0.2); return { models: [{ id: "whisper-small", name: "Whisper Small", size: 966_000_000, installed: speech >= 1, recommended: true }], busy: speech > 0 && speech < 1 ? "whisper-small" : null, progress: speech > 0 && speech < 1 ? { fraction: speech } : null, error: null }; },
  "speech.model.download": () => { speech = 0.1; return null; },
};
const REPLIES: Record<string, (args: Record<string, never>) => unknown> = {
  studio_thread_fork: () => structuredClone(stored),
  l8engine_call: ({ command, params }) => ENGINE[command]?.(params) ?? null,
  "plugin:event|listen": ({ event, handler }) => { if (event === "ai:confirm") confirmations.push(handler); return handler; },
  "plugin:dialog|open": () => ["C:/Roh/latte-art.mp4", "C:/Roh/außenansicht.jpg"],
  ai_agent: (args) => answer(args as never),
  ai_cancel: () => { cancel(); return null; },
  ai_confirm: () => true,
  ai_profiles: () => [profile("codex", "ChatGPT (über Codex)", "default"), profile("anthropic", "Anthropic (API-Key)", "claude-sonnet-5-5"), profile("ollama", "Ollama", null), { id: "custom", label: "Eigener Endpunkt", defaultModel: null, needsKey: false, ready: true, baseUrl: "http://localhost:8000/v1" }],
  ai_models: () => { if (state === "address") throw "Eigener Endpunkt ist nicht erreichbar. Läuft der Server?"; return ["default", "gpt-5.5", "gpt-5.5-mini"]; },
  ai_model_tools: () => "tools",
  ai_key_status: () => ({ set: false, last4: null }),
  ai_cli_status: () => state === "setup" ? { ready: false, hint: "Melde dich bei Codex an.", command: "codex login" } : state === "missing" ? { ready: false, hint: "ChatGPT läuft hier über Codex, ein Programm von OpenAI. Es fehlt auf diesem Rechner: Installiere es und melde dich darin mit deinem ChatGPT-Konto an. Oder wähle oben einen anderen Anbieter.", command: null } : { ready: true, hint: null, command: null },
  license_status: () => state === "locked" ? { state: "expired" } : { state: "trial", daysLeft: 14 },
  studio_projects: () => [],
  studio_project_create: ({ name }) => ({ path: `C:/Videos/L8 Studio/${String(name)}/${String(name)}.ecproj` }),
  studio_thread_load: ({ id }) => structuredClone(threads.get(id)),
  studio_thread_save: () => { if (state === "full") throw "Der Datenträger ist voll."; return null; },
  studio_version_create: ({ end }) => ({ id: `v-${String(end)}`, number: 3, createdAt: Date.now(), end, image: stored.versions[0]?.image ?? null }),
  studio_version_restore: () => stored.versions.at(-1),
  studio_media_check: ({ paths }) => (paths as string[]).map((path) => ({ path, problem: path.endsWith(".txt") ? "unsupported" : path.endsWith(".jpg") ? "empty" : "missing" })),
  studio_version_current: () => state === "edited" ? null : useStudioStore.getState().threads[stored.id]?.versions.at(-1)?.id ?? null,
  studio_styles: () => studioStyles(),
  studio_style_save: ({ style }) => style,
};
let callbacks = 0;
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", { value: { unregisterListener: () => {} }, configurable: true });
Object.defineProperty(window, "__TAURI_INTERNALS__", { value: { metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
  transformCallback: (callback: (event: { payload: unknown }) => void) => { callbacks += 1; listeners.set(callbacks, callback); return callbacks; },
  invoke: async (command: string, args: Record<string, never>) => REPLIES[command]?.(args) ?? null }, configurable: true });
useProjectStore.setState({ path: PROJECT, epoch: 1 });

const store = useStudioStore.getState();
if (state === "elsewhere") setTimeout(() => { store.setTarget({ profile: "ollama", model: "qwen3:8b", local: true, address: "http://localhost:11434/v1", recipient: null }); }, 1_500);
const NEW = new Set(["address", "empty", "setup", "missing", "notice", "locked", "chips"]);
if (!NEW.has(state)) void store.openThread(stored.id).then(() => {
  const start = () => {
    if (!useStudioStore.getState().target) { setTimeout(start, 50); return; }
    if (["finished", "edited", "long", "interrupted", "local"].includes(state)) return;
    store.changeDraft({ files: state === "broken" ? ["C:/Roh/interview-teil-1.mp4", "C:/Roh/notizen.txt", "C:/Roh/außenansicht.jpg"] : [], text: state === "question" ? "Bau noch einen Abspann." : "Mach daraus ein schnelles Reel im Takt der Musik, mit Untertiteln." });
    store.send();
    if (state === "queue" || state === "elsewhere") for (const text of ["Danach bitte dieselbe Fassung in 16:9 anlegen", "Den Titel oben links statt mittig", "Exportieren"]) { store.changeDraft({ text, files: text.startsWith("Den") ? ["C:/Roh/logo.png"] : [] }); store.send(); }
  };
  start();
});
if (state === "chips") store.changeDraft({ text: "Nimm die beiden Clips und mach es so ruhig wie im Stil.", files: ["C:/Roh/latte-art.mp4", "C:/Roh/ein-sehr-langer-dateiname-von-der-kamera-0001.mov"], notes: [{ id: "n", comp: 1, from: 3.2, to: 5, x: null, y: null, text: "Hier langsamer" }], styles: [{ id: "warm", name: "Warm & ruhig", instructions: "" }], layers: [{ comp: 1, layer: 1, name: "Titel" }], plan: true });
Object.assign(window, { studio: useStudioStore });

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
const width = query.get("width");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><div className="editor" style={{ height: "100dvh", padding: 6, background: "var(--l8-ground)" }}>
  <main className="editor-workspace studio-workspace" style={{ height: "100%" }}><section className="studio-panel" aria-label="Gespräch" style={{ width: width ? Number(width) : "100%", height: "100%", overflow: "hidden" }}><StudioConversation /></section></main>
</div></QueryClientProvider></MotionProvider>);
