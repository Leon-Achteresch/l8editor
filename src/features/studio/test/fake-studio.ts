import type { AiProfile } from "@/features/ai-chat/types/ai-profile";
import { useProjectStore } from "@/stores/project-store";
import type { StudioAgentTurn as AgentTurn } from "../types/studio-outcome";
import type { FakeStudio, FakeTurn } from "../types/studio-test-backend";
import type { StudioThread } from "../types/studio-thread";
import type { StudioTurn } from "../types/studio-turn";

const FINISHED: AgentTurn = { messages: [{ role: "assistant", content: [{ type: "text", text: "Fertig." }] }], pendingResults: [], undoable: true, projectEpoch: 1, error: null };
const profile = (id: AiProfile["id"], baseUrl: string | null): AiProfile => ({ id, label: id, needsKey: false, ready: true, baseUrl, defaultModel: null });
const PROFILES = [profile("codex", null), profile("claude", null), profile("ollama", "http://localhost:11434/v1"), profile("custom", "http://localhost:8000/v1")];
const CANCELLED: AgentTurn = { ...FINISHED, messages: [], error: "Anfrage abgebrochen." };

export function createFakeStudio(): FakeStudio {
  return {
    path: null, dirty: false, epoch: 1, items: [], layers: {}, turns: [], threads: new Map(), versions: [], profiles: PROFILES, current: null, originals: [], missing: new Set(), broken: new Map(),
    capacity: { running: 1, most: 1, freeMemoryGb: 8, mayStart: false }, opening: false, found: [], calls: [], failing: new Map(), holding: new Map(), dialog: "Speichern", confirm: null,
  };
}

export function showOpenProject(studio: FakeStudio) {
  useProjectStore.getState().setProject(studio.path, studio.epoch);
}

function replaceProject(studio: FakeStudio, path: string | null) {
  studio.path = path;
  studio.dirty = false;
  studio.epoch += 1;
  studio.items = [];
}

function engine(studio: FakeStudio, command: string, params: Record<string, unknown>) {
  if (command === "project.summary") return { path: studio.path, dirty: studio.dirty, undo: [], items: studio.items };
  if (command === "file.newProject") replaceProject(studio, null);
  if (command === "file.open") {
    if (studio.missing.has(String(params.path))) throw `cannot read ${String(params.path)}: Das System kann die angegebene Datei nicht finden. (os error 2)`;
    replaceProject(studio, String(params.path));
  }
  if (command === "file.saveAs" || command === "file.save") { studio.path = String(params.path); studio.dirty = false; }
  if (command === "file.import") {
    const [path] = params.paths as string[];
    const trouble = studio.broken.get(path);
    if (trouble !== undefined) return { comps: [], items: [], errors: [`${path}: I/O error: ${trouble} (os error 2)`] };
    const id = studio.items.length + 1;
    studio.items = [...studio.items, { id, name: path.split(/[\\/]/).at(-1) ?? path, type: path.endsWith(".mp3") ? "Audio" : "Video", size: [1920, 1080], duration: 12 }];
    return { comps: [], items: [id], errors: [] };
  }
  if (command === "comp.info") return { duration: 10, layers: studio.layers[Number(params.comp)] ?? [] };
  if (command === "item.metadata") return { item: { hasAudio: true } };
  return null;
}

function newVersion(studio: FakeStudio, end: number) {
  const version = { id: `v${studio.versions.length + 1}`, number: studio.versions.length + 1, createdAt: 1, end, image: null };
  studio.versions.push(version);
  return version;
}

function startTurn(studio: FakeStudio, args: { id: string; profile: string; messages: FakeTurn["messages"]; studio: StudioTurn; onEvent: { onmessage: (event: unknown) => void } }) {
  return new Promise<AgentTurn>((resolve, reject) => {
    studio.turns.push({
      id: args.id, profile: args.profile, messages: args.messages, studio: args.studio, project: args.studio.place === "background" ? studio.threads.get(args.studio.thread)?.project ?? null : studio.path,
      emit: (event) => args.onEvent.onmessage(event),
      finish: (turn = {}) => {
        const behind = args.studio.place === "background";
        if (!behind) studio.dirty = true;
        const asked = args.messages.at(-1);
        resolve({ ...FINISHED, ...(behind && asked ? { background: { asked, version: newVersion(studio, args.messages.length + 1), problem: null } } : {}), ...turn });
      },
      fail: (reason) => reject(reason),
    });
  });
}

export async function answerInvoke(studio: FakeStudio, command: string, args: Record<string, unknown>): Promise<unknown> {
  const name = command === "l8engine_call" ? String(args.command) : command;
  studio.calls.push([name, command === "l8engine_call" ? args.params : args]);
  await studio.holding.get(name);
  const failure = studio.failing.get(name);
  if (failure !== undefined) throw failure;
  if (command === "l8engine_call") return engine(studio, name, args.params as Record<string, unknown>);
  if (command === "ai_agent") return startTurn(studio, args as unknown as Parameters<typeof startTurn>[1]);
  if (command === "ai_profiles") return studio.profiles;
  if (command === "ai_cancel") {
    const turn = studio.turns.find((known) => known.id === args.id);
    if (studio.opening && turn?.studio.place === "background") turn.fail("Anfrage abgebrochen.");
    else turn?.finish(CANCELLED);
    return null;
  }
  if (command === "ai_confirm") return true;
  if (command === "studio_projects") return [...studio.threads.values()].map((thread) => ({ path: thread.project, name: thread.title, updatedAt: thread.updatedAt, exists: true, threads: [thread] }));
  if (command === "studio_project_create") return { path: `C:\\Videos\\${String(args.name)}\\${String(args.name)}.ecproj` };
  if (command === "studio_thread_save") {
    const thread = structuredClone(args.thread) as StudioThread;
    studio.threads.set(thread.id, thread);
    return null;
  }
  if (command === "studio_thread_load") {
    const thread = studio.threads.get(String(args.id));
    if (!thread) throw "Diesen Chat gibt es nicht mehr.";
    return { ...structuredClone(thread), versions: [...studio.originals, ...thread.versions] };
  }
  if (command === "studio_thread_update") return { ...studio.threads.get(String(args.id)), ...(args.patch as object) };
  if (command === "studio_thread_delete") { studio.threads.delete(String(args.id)); return null; }
  if (command === "studio_version_create") {
    if (!studio.dirty) return null;
    studio.dirty = false;
    const version = newVersion(studio, Number(args.end));
    studio.current = version.id;
    return version;
  }
  if (command === "studio_thread_fork") {
    const source = studio.threads.get(String(args.thread));
    const fork = { ...structuredClone(source), id: "fork", title: String(args.title), project: "C:\\Videos\\Variante.ecproj", queue: [], versions: [] } as unknown as StudioThread;
    studio.threads.set(fork.id, fork);
    return structuredClone(fork);
  }
  if (command === "studio_capacity") return studio.capacity;
  if (command === "studio_thread_search") return studio.found;
  if (command === "studio_fonts_add") return (args.files as string[]).map((path) => ({ family: path.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, ""), weights: [400], italic: false }));
  if (command === "studio_media_check") return (args.paths as string[]).map((path) => ({ path, problem: studio.broken.get(path) ?? null }));
  if (command === "studio_version_current") return studio.current;
  if (command === "studio_version_restore") studio.current = String(args.version);
  if (command === "studio_version_restore") return { id: "sicherung", number: 9, createdAt: 1, end: 2, image: null };
  return null;
}
