import { invoke } from "@tauri-apps/api/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { useBackupRequest } from "@/stores/backup-request-store";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { engineCall, snapshotSchema } from "../lib/engine";
import { parseRecentProjects, RECENT_PROJECTS_KEY } from "../overview/lib/recent-projects";
import { EditorSession } from "./EditorSession";
import { OlderBackupNotice } from "./OlderBackupNotice";
import { restoreBackup } from "./lib/restore-backup";
import { MotionProvider } from "@/providers/motion-provider";
import type { StartReport } from "./types/editor-session";

const events = vi.hoisted(() => ({ emit: (payload: unknown) => { void payload; } }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn((_name: string, handler: (event: { payload: unknown }) => void) => { events.emit = (payload) => handler({ payload }); return Promise.resolve(() => {}); }) }));
vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), engineCall: vi.fn() }));

const toasts = vi.hoisted(() => ({ warning: vi.fn(), error: vi.fn(), dismiss: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: toasts }));

const EMPTY = snapshotSchema.parse({ project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null, viewer: [], comp: null });
const RECOVERY = { project: "C:\\Videos\\Intro.ecproj", path: "C:\\Videos\\Intro auto-save 2.ecproj", savedAt: 1_766_440_000_000 };
const execute = vi.fn();
const onOverview = vi.fn();

function start(report: { damaged: boolean; crashed?: string; recovery: StartReport["recovery"] }, snapshot = EMPTY) {
  vi.mocked(engineCall).mockImplementation((command, params) => Promise.resolve(command === "l8.startReport" && !params ? { crashed: null, ...report } : null));
  render(<QueryClientProvider client={new QueryClient()}><EditorSession snapshot={snapshot} busy={false} execute={execute} onOverview={onOverview} /></QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear();
  useEditorSettings.setState(DEFAULT_EDITOR_SETTINGS);
  useBackupRequest.setState({ requested: null, opened: null });
  vi.mocked(invoke).mockReset();
  execute.mockResolvedValue(true);
});

it("offers the backup after a crash and links it to the original project", async () => {
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: RECOVERY.path, openedAt: 9 }, { path: RECOVERY.project, openedAt: 5 }]));
  start({ damaged: false, recovery: RECOVERY });
  expect(await screen.findByText(/„Intro/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Sicherung öffnen" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(execute.mock.calls).toEqual([["file.open", { path: RECOVERY.path }], ["project.summary", {}]]);
  expect(engineCall).toHaveBeenCalledWith("l8.adoptBackup", { path: RECOVERY.path, project: RECOVERY.project });
  expect(engineCall).toHaveBeenLastCalledWith("l8.startReport", { done: true });
  expect(parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY)).map((project) => project.path)).toEqual([RECOVERY.project]);
});

it("keeps asking when the backup cannot be opened", async () => {
  execute.mockResolvedValue(false);
  start({ damaged: false, recovery: RECOVERY });
  await userEvent.click(await screen.findByRole("button", { name: "Sicherung öffnen" }));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(engineCall).not.toHaveBeenCalledWith("l8.startReport", { done: true });
});

it("continues with the chosen start screen when the backup is declined", async () => {
  useEditorSettings.getState().change("general", { startScreen: "overview" });
  start({ damaged: false, recovery: RECOVERY });
  await userEvent.click(await screen.findByRole("button", { name: "Nicht öffnen" }));
  await waitFor(() => expect(onOverview).toHaveBeenCalledOnce());
  expect(execute).not.toHaveBeenCalled();
});

it("reports damaged settings once and opens the last project", async () => {
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: "C:\\Videos\\Letztes.ecproj", openedAt: 5 }]));
  useEditorSettings.getState().change("general", { startScreen: "last" });
  start({ damaged: true, recovery: null });
  await waitFor(() => expect(toasts.warning).toHaveBeenCalledOnce());
  await waitFor(() => expect(execute.mock.calls).toEqual([["file.open", { path: "C:\\Videos\\Letztes.ecproj" }]]));
});

it.each([null, RECOVERY, { ...RECOVERY, project: null }])("shows the overview when the app ended unexpectedly with the last project", async (recovery) => {
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: RECOVERY.project, openedAt: 5 }]));
  useEditorSettings.getState().change("general", { startScreen: "last" });
  start({ damaged: false, crashed: RECOVERY.project, recovery });
  if (recovery) await userEvent.click(await screen.findByRole("button", { name: "Nicht öffnen" }));
  await waitFor(() => expect(onOverview).toHaveBeenCalledExactlyOnceWith("Die App wurde mit deinem letzten Projekt nicht normal beendet. Öffne es hier."));
  expect(execute).not.toHaveBeenCalled();
});

it("opens the last project when the app ended unexpectedly with another one", async () => {
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: "C:\\Videos\\Letztes.ecproj", openedAt: 5 }]));
  useEditorSettings.getState().change("general", { startScreen: "last" });
  start({ damaged: false, crashed: RECOVERY.project, recovery: null });
  await waitFor(() => expect(execute).toHaveBeenCalledWith("file.open", { path: "C:\\Videos\\Letztes.ecproj" }));
  expect(onOverview).not.toHaveBeenCalled();
});

it("leaves an already opened project alone", async () => {
  useEditorSettings.getState().change("general", { startScreen: "overview" });
  start({ damaged: false, recovery: null }, { ...EMPTY, project: { ...EMPTY.project, path: "C:\\offen.ecproj" } });
  await waitFor(() => expect(engineCall).toHaveBeenCalledWith("l8.startReport"));
  await act(async () => { await Promise.resolve(); });
  expect(onOverview).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
});

it("shows failed automatic backups until one succeeds", async () => {
  start({ damaged: false, recovery: null });
  await act(async () => { await Promise.resolve(); });
  act(() => events.emit({ error: "Datenträger voll" }));
  expect(toasts.error).toHaveBeenCalledWith("Automatische Sicherung fehlgeschlagen.", expect.objectContaining({ description: "Datenträger voll" }));
  act(() => events.emit({ path: "C:\\ok.ecproj" }));
  expect(toasts.dismiss).toHaveBeenCalled();
});

it("opens a backup requested in the settings", async () => {
  start({ damaged: false, recovery: null });
  act(() => useBackupRequest.getState().request({ path: RECOVERY.path, project: null }));
  await waitFor(() => expect(engineCall).toHaveBeenCalledWith("l8.adoptBackup", { path: RECOVERY.path, project: null }));
  expect(useBackupRequest.getState().requested).toBeNull();
});

it("says that an older backup is open until it is saved or replaced", async () => {
  vi.mocked(engineCall).mockResolvedValue({ savedAt: RECOVERY.savedAt, projectNewer: true });
  await restoreBackup(execute, RECOVERY);
  const { rerender } = render(<MotionProvider><OlderBackupNotice project={EMPTY.project} execute={execute} /></MotionProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Projektdatei öffnen" }));
  expect(execute).toHaveBeenLastCalledWith("file.open", { path: RECOVERY.project });
  expect(screen.getByRole("status").textContent).toMatch(/Sicherung vom 22\.12\.2025.*Projektdatei ist neuer und bleibt unverändert/);
  rerender(<MotionProvider><OlderBackupNotice project={{ ...EMPTY.project, path: "C:\\Videos\\Neu.ecproj" }} execute={execute} /></MotionProvider>);
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  rerender(<MotionProvider><OlderBackupNotice project={{ ...EMPTY.project, epoch: 7 }} execute={execute} /></MotionProvider>);
  expect(screen.queryByRole("status")).toBeNull();
});

it("shows no notice when the backup is newer than the project file", async () => {
  vi.mocked(engineCall).mockResolvedValue({ savedAt: RECOVERY.savedAt, projectNewer: false });
  await restoreBackup(execute, RECOVERY);
  expect(useBackupRequest.getState().opened).toBeNull();
});

it("leaves the start screen out when the app was started with a file", async () => {
  vi.mocked(invoke).mockResolvedValue(true);
  useEditorSettings.getState().change("general", { startScreen: "last" });
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: "C:\\Videos\\Letztes.ecproj", openedAt: 5 }]));
  start({ damaged: false, recovery: null });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("handover_received"));
  await act(async () => {});
  expect(execute).not.toHaveBeenCalled();
});
