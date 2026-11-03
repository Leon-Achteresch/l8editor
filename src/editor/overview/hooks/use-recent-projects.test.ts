import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useRecentProjects } from "./use-recent-projects";
import { RECENT_PROJECTS_KEY } from "../lib/recent-projects";

it("keeps readable recent projects available when saving exceeds the storage quota", () => {
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: "/older.ecproj", openedAt: 1 }]));
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceeded"); });
  const { result } = renderHook(() => useRecentProjects("/current.ecproj"));
  expect(result.current.projects.map((project) => project.path)).toEqual(["/current.ecproj", "/older.ecproj"]);
  expect(result.current.storageError).not.toBeNull();
});

it("clears a previous read error when a later cross-window update succeeds", () => {
  const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => { throw new Error("Storage unavailable"); });
  const { result } = renderHook(() => useRecentProjects(null));
  expect(result.current.storageError).not.toBeNull();
  getItem.mockRestore();
  localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: "/recovered.ecproj", openedAt: 2 }]));
  act(() => window.dispatchEvent(new StorageEvent("storage", { key: RECENT_PROJECTS_KEY })));
  expect(result.current.projects).toEqual([{ path: "/recovered.ecproj", openedAt: 2 }]);
  expect(result.current.storageError).toBeNull();
});
