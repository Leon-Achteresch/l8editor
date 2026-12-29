import type { WorkspaceView } from "../types/workspace-view";

const PATHS: Record<WorkspaceView, string> = { editor: "/", studio: "/studio" };

export const WORKSPACE_VIEWS: readonly { id: WorkspaceView; label: string }[] = [
  { id: "editor", label: "Editor" },
  { id: "studio", label: "KI-Studio" },
];

let afterSwitch: (() => void) | null = null;

export const VIEW_SHORTCUT = "Cmd+Shift+B";

export function workspaceViewHref(view: WorkspaceView) {
  return `#${PATHS[view]}`;
}

export function openWorkspaceView(view: WorkspaceView, then: (() => void) | null = null) {
  afterSwitch = then;
  window.location.hash = PATHS[view];
}

export function takeViewAction() {
  const run = afterSwitch;
  afterSwitch = null;
  return run;
}

export function otherWorkspaceView(view: WorkspaceView) {
  return WORKSPACE_VIEWS.find(({ id }) => id !== view) ?? WORKSPACE_VIEWS[0];
}
