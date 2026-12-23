import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { CollabNotice } from "./CollabNotice";
import { IDLE_STATUS } from "./lib/idle-status";
import { useCollabStore } from "./lib/collab-store";
import type { CollabStatus } from "./types/collab";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

const participants: CollabStatus["participants"] = [{ id: 0, name: "Anna", color: 0, role: "edit", connected: true, left: false }];
const show = (status: Partial<CollabStatus>) => act(() => { useCollabStore.setState({ status: { ...IDLE_STATUS, participants, ...status } }); });

beforeEach(() => {
  invoke.mockReset().mockResolvedValue(undefined);
  useCollabStore.setState({ status: IDLE_STATUS });
});

it("tells a guest what happened and closes once the copy is saved", async () => {
  const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<CollabNotice execute={execute} />);
  show({ role: "guest", phase: "ended", ended: "stopped" });
  expect(screen.getByRole("status").textContent).toBe("Anna hat die Sitzung beendet. Das Projekt ist jetzt deine eigene Kopie.");
  await userEvent.click(screen.getByRole("button", { name: "Kopie speichern …" }));
  expect(execute).toHaveBeenCalledWith("file.saveAs");
  expect(invoke).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Kopie speichern …" }));
  expect(invoke).toHaveBeenCalledWith("collab_close");
});

it("closes by itself when there is nothing to tell", () => {
  render(<CollabNotice execute={vi.fn()} />);
  show({ role: "guest", phase: "ended", ended: "moved" });
  expect(screen.queryByRole("status")).toBeNull();
  expect(invoke).toHaveBeenCalledWith("collab_close");
});

it("shows lost connections and arriving media", () => {
  render(<CollabNotice execute={vi.fn()} />);
  show({ role: "guest", phase: "active", media: 0.456 });
  expect(screen.getByText(/Medien werden übertragen · 46\s%/)).toBeTruthy();
  show({ role: "guest", phase: "reconnecting" });
  expect(screen.getByRole("status").textContent).toContain("Verbindung unterbrochen");
  show({ role: "guest", phase: "active", mediaProblem: "Für die Medien ist nicht genug Platz frei." });
  expect(screen.getByText(/nicht genug Platz/)).toBeTruthy();
});
