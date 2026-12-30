import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import "../../src/lib/zod-jitless";
import { createQueryClient } from "../../src/lib/query-client";
import { AppProviders } from "../../src/providers/app-providers";
import { MotionProvider } from "../../src/providers/motion-provider";
import { createAppRouter } from "../../src/router";
import { useUiStore } from "../../src/stores/ui-store";
import { studioEngine } from "./lib/studio-engine-fixture";
import { studioProjects, studioThread } from "./lib/studio-threads-fixture";
import "../../src/App.css";

const query = new URLSearchParams(location.search);
const kind = query.get("state") ?? "chats";
useUiStore.getState().change({ theme: query.get("theme") === "dark" ? "dark" : "light", motion: query.get("motion") === "reduced" ? "reduced" : "system" });

const engine = studioEngine({ empty: kind === "empty", scenes: kind === "scenes" });
let projects = studioProjects(kind);
const patchThread = (id: string, patch: object) => {
  projects = projects.map((project) => ({ ...project, threads: project.threads.map((thread) => thread.id === id ? { ...thread, ...patch } : thread) }));
  return projects.flatMap((project) => project.threads).find((thread) => thread.id === id);
};
const ENGINE_REPLIES: Record<string, () => unknown> = {
  "l8.editorState": engine.state,
  "project.summary": () => ({ ...engine.state().snapshot.project, undo: [], items: [] }),
  "l8.frame": () => ({ src: engine.frame, time: 0 }),
  "l8.startReport": () => ({ damaged: false, crashed: null, recovery: null }),
};
const REPLIES: Record<string, (args: Record<string, never>) => unknown> = {
  l8engine_call: ({ command }) => ENGINE_REPLIES[command]?.() ?? null,
  l8engine_editor_update: ({ params }) => { const { command, params: values } = params as { command: string; params: Record<string, unknown> }; return engine.run(command, values); },
  handover_received: () => false,
  handover_opened: () => [],
  license_status: () => ({ state: "trial", daysLeft: 14 }),
  ai_profiles: () => [{ id: "codex", label: "ChatGPT (über Codex)", defaultModel: "default", needsKey: false, ready: true, baseUrl: null }],
  ai_models: () => ["default"],
  ai_cli_status: () => ({ ready: true, hint: null, command: null }),
  studio_projects: () => projects,
  studio_thread_load: ({ id }) => studioThread(projects, id),
  studio_thread_update: ({ id, patch }) => patchThread(id, patch),
  studio_thread_delete: ({ id }) => { projects = projects.map((project) => ({ ...project, threads: project.threads.filter((thread) => thread.id !== id) })).filter(({ threads }) => threads.length); return null; },
  studio_styles: () => [],
};
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", { value: { unregisterListener: () => {} }, configurable: true });
Object.defineProperty(window, "__TAURI_INTERNALS__", { value: { metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } }, transformCallback: () => 0,
  invoke: async (command: string, args: Record<string, never>) => REPLIES[command]?.(args) ?? null }, configurable: true });
Object.assign(window, { studioCalls: engine.calls });

const client = createQueryClient();
const router = createAppRouter(client);
const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><AppProviders queryClient={client}><RouterProvider router={router} /></AppProviders></MotionProvider>);
