import { act, renderHook, waitFor } from "@testing-library/react";
import { Update, check } from "@tauri-apps/plugin-updater";
import { message } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBackgroundAnswersStore } from "@/stores/background-answers-store";
import { protectUnsavedProject } from "../lib/project-safety";
import { exportIsRunning, updateSpaceProblem } from "../lib/update-safety";
import { useDesktopUpdates } from "./use-desktop-updates";

const info = vi.hoisted(() => ({ data: { version: "0.1.0", platform: "macos", arch: "aarch64", updatesConfigured: true } }));
vi.mock("./use-desktop-info", () => ({ useDesktopInfo: () => info }));
vi.mock("@tauri-apps/plugin-updater", async (original) => ({ ...await original<typeof import("@tauri-apps/plugin-updater")>(), check: vi.fn() }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn() }));
vi.mock("../lib/update-safety", () => ({ exportIsRunning: vi.fn(), updateSpaceProblem: vi.fn(), installWithSessionEnded: (update: Update) => update.install() }));
vi.mock("../lib/project-safety", () => ({ protectUnsavedProject: vi.fn() }));

function availableUpdate() {
  const update = new Update({ rid: 1, currentVersion: "0.1.0", version: "0.2.0", body: "New tools", rawJson: {} });
  vi.spyOn(update, "close").mockResolvedValue();
  vi.spyOn(update, "download").mockImplementation(async (callback) => {
    callback?.({ event: "Started", data: { contentLength: 100 } });
    callback?.({ event: "Progress", data: { chunkLength: 100 } });
    callback?.({ event: "Finished" });
  });
  vi.spyOn(update, "install").mockResolvedValue();
  vi.mocked(check).mockResolvedValue(update);
  return update;
}

beforeEach(() => {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  vi.mocked(check).mockReset();
  vi.mocked(relaunch).mockReset();
  vi.mocked(message).mockReset();
  useBackgroundAnswersStore.setState({ answers: [], inApp: null });
  vi.mocked(protectUnsavedProject).mockReset().mockResolvedValue(true);
  vi.mocked(exportIsRunning).mockReset().mockResolvedValue(false);
  vi.mocked(updateSpaceProblem).mockReset().mockResolvedValue(null);
  info.data.updatesConfigured = true;
});

describe("desktop update lifecycle", () => {
  it("waits for a running export and installs once it is finished", async () => {
    vi.useFakeTimers();
    try {
      const update = availableUpdate();
      vi.mocked(exportIsRunning).mockResolvedValue(true);
      const { result } = renderHook(() => useDesktopUpdates());
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(result.current).toMatchObject({ phase: "downloaded", waitsForWork: true });
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(update.install).not.toHaveBeenCalled();
      expect(protectUnsavedProject).not.toHaveBeenCalled();
      vi.mocked(exportIsRunning).mockResolvedValue(false);
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(update.install).toHaveBeenCalledTimes(1);
      expect(result.current).toMatchObject({ phase: "installed", waitsForWork: false });
      vi.mocked(exportIsRunning).mockResolvedValue(true);
      await act(() => result.current.restart());
      expect(relaunch).not.toHaveBeenCalled();
      expect(result.current.error).toContain("Export");
    } finally { vi.useRealTimers(); }
  });

  it("waits for the studio AI and asks before it restarts the app", async () => {
    vi.useFakeTimers();
    try {
      const update = availableUpdate();
      useBackgroundAnswersStore.setState({ inApp: "Kaffee fließt" });
      const { result } = renderHook(() => useDesktopUpdates());
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(result.current).toMatchObject({ phase: "downloaded", waitsForWork: true });
      expect(update.install).not.toHaveBeenCalled();
      useBackgroundAnswersStore.setState({ inApp: null });
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(update.install).toHaveBeenCalledTimes(1);
      useBackgroundAnswersStore.setState({ answers: [{ project: "a", title: "Logo", stop: async () => {} }] });
      vi.mocked(message).mockResolvedValue("Weiterarbeiten");
      await act(() => result.current.restart());
      expect(message).toHaveBeenCalledTimes(1);
      expect(relaunch).not.toHaveBeenCalled();
      vi.mocked(message).mockResolvedValue("Stoppen und neu starten");
      await act(() => result.current.restart());
      expect(relaunch).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it("does not end an export that started while the save question was open", async () => {
    const update = availableUpdate();
    vi.mocked(exportIsRunning).mockResolvedValueOnce(false).mockResolvedValue(true);
    const { result } = renderHook(() => useDesktopUpdates());
    await waitFor(() => expect(result.current).toMatchObject({ phase: "downloaded", waitsForWork: true }));
    expect(protectUnsavedProject).toHaveBeenCalledTimes(1);
    expect(update.install).not.toHaveBeenCalled();
  });

  it("keeps the running app when the disk is too full and allows another attempt", async () => {
    const update = availableUpdate();
    vi.mocked(updateSpaceProblem).mockResolvedValueOnce("Zu wenig Speicherplatz");
    const { result } = renderHook(() => useDesktopUpdates());
    await waitFor(() => expect(result.current.error).toBe("Zu wenig Speicherplatz"));
    expect(updateSpaceProblem).toHaveBeenCalledWith(100);
    expect(result.current.phase).toBe("downloaded");
    expect(update.install).not.toHaveBeenCalled();
    await act(() => result.current.install());
    expect(update.install).toHaveBeenCalledTimes(1);
  });

  it("announces every skipped version and ignores damaged notes", async () => {
    const note = { de: "Masken", en: "Masks" };
    const release = (version: string) => ({ version, date: "2026-12-23", new: [note], improved: [], fixed: [] });
    const announce = async (releaseNotes: unknown) => {
      vi.mocked(check).mockResolvedValue(new Update({ rid: 1, currentVersion: "0.1.0", version: "0.3.0", body: "Text", rawJson: { releaseNotes } }));
      const { result } = renderHook(() => useDesktopUpdates("notify"));
      await waitFor(() => expect(result.current.phase).toBe("available"));
      return result.current;
    };
    expect((await announce(["0.4.0", "0.2.0", "0.3.0", "0.1.0"].map(release))).releases.map(({ version }) => version)).toEqual(["0.3.0", "0.2.0"]);
    expect(await announce([{ ...release("0.3.0"), new: [{ de: "<img src=x>", en: "x" }] }])).toMatchObject({ releases: [], notes: "Text" });
    expect((await announce(undefined)).releases).toEqual([]);
  });

  it("checks automatically and installs only on request", async () => {
    const update = availableUpdate();
    const { result } = renderHook(() => useDesktopUpdates("notify"));
    await waitFor(() => expect(result.current.phase).toBe("available"));
    expect(check).toHaveBeenCalledWith({ timeout: 30_000 });
    expect(update.download).not.toHaveBeenCalled();
    await act(() => result.current.download());
    expect(result.current.phase).toBe("downloaded");
    expect(result.current.downloaded).toBe(100);
    expect(update.download).toHaveBeenCalledWith(expect.any(Function), { timeout: 3_600_000 });
    expect(update.install).not.toHaveBeenCalled();
    await act(() => result.current.install());
    expect(protectUnsavedProject).toHaveBeenCalledWith("Update installieren");
    expect(update.install).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe("installed");
    expect(relaunch).not.toHaveBeenCalled();
    await act(() => result.current.restart());
    expect(protectUnsavedProject).toHaveBeenLastCalledWith("Neustart");
    expect(relaunch).toHaveBeenCalledTimes(1);
  });

  it("keeps the downloaded update when saving is cancelled or fails", async () => {
    const update = availableUpdate();
    const { result } = renderHook(() => useDesktopUpdates("notify"));
    await waitFor(() => expect(result.current.phase).toBe("available"));
    await act(() => result.current.download());
    vi.mocked(protectUnsavedProject).mockResolvedValue(false);
    await act(() => result.current.install());
    expect(result.current.phase).toBe("downloaded");
    expect(update.install).not.toHaveBeenCalled();
    vi.mocked(protectUnsavedProject).mockRejectedValue(new Error("Disk full"));
    await act(() => result.current.install());
    expect(result.current.phase).toBe("downloaded");
    expect(result.current.error).toContain("Projekt speichern");
    expect(update.install).not.toHaveBeenCalled();
  });

  it("does not install a failed or unsigned download and allows retry", async () => {
    const update = availableUpdate();
    vi.mocked(update.download).mockRejectedValueOnce(new Error("Bad signature"));
    const { result } = renderHook(() => useDesktopUpdates("notify"));
    await waitFor(() => expect(result.current.phase).toBe("available"));
    await act(() => result.current.download());
    expect(result.current.phase).toBe("available");
    expect(result.current.error).toContain("Signaturprüfung");
    await act(() => result.current.install());
    expect(update.install).not.toHaveBeenCalled();
    await act(() => result.current.download());
    expect(result.current.phase).toBe("downloaded");
  });

  it("allows retry after a connection error without exposing native error details", async () => {
    vi.mocked(check).mockRejectedValueOnce(new Error("private-header-value")).mockResolvedValue(null);
    const { result } = renderHook(() => useDesktopUpdates("notify"));
    await waitFor(() => expect(result.current.phase).toBe("error"));
    expect(result.current.error).not.toContain("private-header-value");
    await act(() => result.current.check());
    expect(result.current.phase).toBe("current");
    expect(result.current.checkedAt).toEqual(expect.any(Number));
  });

  it("does not check from an unconfigured build", async () => {
    info.data.updatesConfigured = false;
    const { result } = renderHook(() => useDesktopUpdates("notify"));
    await act(() => result.current.check());
    expect(check).not.toHaveBeenCalled();
    expect(result.current.phase).toBe("unavailable");
  });

  it("releases an update arriving after unmount", async () => {
    const update = availableUpdate();
    let resolveCheck: (value: Update | null) => void = () => {};
    vi.mocked(check).mockReturnValue(new Promise((resolve) => { resolveCheck = resolve; }));
    const { unmount } = renderHook(() => useDesktopUpdates("notify"));
    await waitFor(() => expect(check).toHaveBeenCalled());
    unmount();
    await act(async () => { resolveCheck(update); });
    expect(update.close).toHaveBeenCalledTimes(1);
  });

  it("blocks duplicate requests while checking", async () => {
    let resolveCheck: (value: Update | null) => void = () => {};
    vi.mocked(check).mockReturnValue(new Promise((resolve) => { resolveCheck = resolve; }));
    const { result } = renderHook(() => useDesktopUpdates("notify"));
    await waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    await act(() => result.current.check());
    expect(check).toHaveBeenCalledTimes(1);
    await act(async () => { resolveCheck(null); });
  });

  it("does not install after the desktop provider unmounts during the save prompt", async () => {
    const update = availableUpdate();
    const { result, unmount } = renderHook(() => useDesktopUpdates("notify"));
    await waitFor(() => expect(result.current.phase).toBe("available"));
    await act(() => result.current.download());
    let finishSaving: (saved: boolean) => void = () => {};
    vi.mocked(protectUnsavedProject).mockReturnValue(new Promise((resolve) => { finishSaving = resolve; }));
    let installation: Promise<void> | undefined;
    act(() => { installation = result.current.install(); });
    unmount();
    await act(async () => { finishSaving(true); await installation; });
    expect(update.install).not.toHaveBeenCalled();
  });
});

it("automatically downloads and installs a signed update without restarting", async () => {
  const update = availableUpdate();
  const { result } = renderHook(useDesktopUpdates);
  await waitFor(() => expect(result.current.phase).toBe("installed"));
  expect(update.download).toHaveBeenCalledTimes(1);
  expect(protectUnsavedProject).toHaveBeenCalledWith("Update installieren");
  expect(update.install).toHaveBeenCalledTimes(1);
  expect(relaunch).not.toHaveBeenCalled();
});


it("does not reopen the save prompt after automatic installation is cancelled", async () => {
  const update = availableUpdate();
  vi.mocked(protectUnsavedProject).mockResolvedValue(false);
  const { result, rerender } = renderHook(useDesktopUpdates);
  await waitFor(() => expect(result.current.phase).toBe("downloaded"));
  rerender();
  await act(async () => {});
  expect(protectUnsavedProject).toHaveBeenCalledTimes(1);
  expect(update.install).not.toHaveBeenCalled();
  vi.mocked(protectUnsavedProject).mockResolvedValue(true);
  await act(() => result.current.install());
  expect(result.current.phase).toBe("installed");
});
