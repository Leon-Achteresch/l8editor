import { act, renderHook, waitFor } from "@testing-library/react";
import { Update, check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { DesktopSessionContext } from "../lib/session-context";
import type { DesktopTokenProvider } from "../types/desktop";
import { protectUnsavedProject } from "../lib/project-safety";
import { useDesktopUpdates } from "./use-desktop-updates";

const info = vi.hoisted(() => ({ data: { version: "0.1.0", platform: "macos", arch: "aarch64", updatesConfigured: true } }));
vi.mock("./use-desktop-info", () => ({ useDesktopInfo: () => info }));
vi.mock("@tauri-apps/plugin-updater", async (original) => ({ ...await original<typeof import("@tauri-apps/plugin-updater")>(), check: vi.fn() }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));
vi.mock("../lib/project-safety", () => ({ protectUnsavedProject: vi.fn() }));
const getToken = vi.fn<() => Promise<string | null>>();

function Wrapper({ children }: { children: ReactNode }) {
  return <DesktopSessionContext value={getToken}>{children}</DesktopSessionContext>;
}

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
  getToken.mockReset().mockResolvedValue("fresh-session-token");
  vi.mocked(check).mockReset();
  vi.mocked(protectUnsavedProject).mockReset().mockResolvedValue(true);
  info.data.updatesConfigured = true;
});

describe("desktop update lifecycle", () => {
  it("checks automatically, refreshes the download token, and installs only on request", async () => {
    const update = availableUpdate();
    const { result } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.phase).toBe("available"));
    expect(check).toHaveBeenCalledWith({ headers: { Authorization: "Bearer fresh-session-token" }, timeout: 30_000 });
    expect(update.download).not.toHaveBeenCalled();
    getToken.mockResolvedValue("renewed-token");
    await act(() => result.current.download());
    expect(result.current.phase).toBe("downloaded");
    expect(result.current.downloaded).toBe(100);
    expect(update.download).toHaveBeenCalledWith(expect.any(Function), { headers: { Authorization: "Bearer renewed-token" }, timeout: 120_000 });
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
    const { result } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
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
    const { result } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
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
    const { result } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.phase).toBe("error"));
    expect(result.current.error).not.toContain("private-header-value");
    await act(() => result.current.check());
    expect(result.current.phase).toBe("current");
    expect(result.current.checkedAt).toEqual(expect.any(Number));
  });

  it("does not check from an unconfigured build or without authentication", async () => {
    info.data.updatesConfigured = false;
    const { result, unmount } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
    await act(() => result.current.check());
    expect(check).not.toHaveBeenCalled();
    unmount();
    info.data.updatesConfigured = true;
    const anonymous = renderHook(useDesktopUpdates);
    await act(() => anonymous.result.current.check());
    expect(check).not.toHaveBeenCalled();
    expect(anonymous.result.current.phase).toBe("unavailable");
  });

  it("discards a downloaded update when the user signs out", async () => {
    const update = availableUpdate();
    let session: DesktopTokenProvider = getToken;
    const { result, rerender } = renderHook(() => useDesktopUpdates(false), {
      wrapper: ({ children }) => <DesktopSessionContext value={session}>{children}</DesktopSessionContext>,
    });
    await waitFor(() => expect(result.current.phase).toBe("available"));
    await act(() => result.current.download());
    expect(result.current.phase).toBe("downloaded");

    session = null;
    rerender();

    expect(result.current.phase).toBe("idle");
    expect(update.close).toHaveBeenCalledTimes(1);
    await act(() => result.current.install());
    expect(update.install).not.toHaveBeenCalled();
  });

  it("releases an update arriving after unmount", async () => {
    const update = availableUpdate();
    let resolveCheck: (value: Update | null) => void = () => {};
    vi.mocked(check).mockReturnValue(new Promise((resolve) => { resolveCheck = resolve; }));
    const { unmount } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
    await waitFor(() => expect(check).toHaveBeenCalled());
    unmount();
    await act(async () => { resolveCheck(update); });
    expect(update.close).toHaveBeenCalledTimes(1);
  });

  it("blocks duplicate requests while checking", async () => {
    let resolveCheck: (value: Update | null) => void = () => {};
    vi.mocked(check).mockReturnValue(new Promise((resolve) => { resolveCheck = resolve; }));
    const { result } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
    await waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    await act(() => result.current.check());
    expect(check).toHaveBeenCalledTimes(1);
    await act(async () => { resolveCheck(null); });
  });

  it("does not install after the authenticated desktop session unmounts during the save prompt", async () => {
    const update = availableUpdate();
    const { result, unmount } = renderHook(() => useDesktopUpdates(false), { wrapper: Wrapper });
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
  const { result } = renderHook(useDesktopUpdates, { wrapper: Wrapper });
  await waitFor(() => expect(result.current.phase).toBe("installed"));
  expect(update.download).toHaveBeenCalledTimes(1);
  expect(protectUnsavedProject).toHaveBeenCalledWith("Update installieren");
  expect(update.install).toHaveBeenCalledTimes(1);
  expect(relaunch).not.toHaveBeenCalled();
});


it("does not reopen the save prompt after automatic installation is cancelled", async () => {
  const update = availableUpdate();
  vi.mocked(protectUnsavedProject).mockResolvedValue(false);
  const { result, rerender } = renderHook(useDesktopUpdates, { wrapper: Wrapper });
  await waitFor(() => expect(result.current.phase).toBe("downloaded"));
  rerender();
  await act(async () => {});
  expect(protectUnsavedProject).toHaveBeenCalledTimes(1);
  expect(update.install).not.toHaveBeenCalled();
  vi.mocked(protectUnsavedProject).mockResolvedValue(true);
  await act(() => result.current.install());
  expect(result.current.phase).toBe("installed");
});
