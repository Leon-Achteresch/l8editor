import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { CollabPeople } from "./CollabPeople";
import { IDLE_STATUS } from "./lib/idle-status";
import { useCollabStore } from "./lib/collab-store";
import type { CollabStatus, Participant } from "./types/collab";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

const person = (id: number, name: string, more: Partial<Participant> = {}): Participant => ({ id, name, color: id, role: "edit", connected: true, left: false, ...more });
const show = (status: Partial<CollabStatus>) => act(() => { useCollabStore.setState({ status: { ...IDLE_STATUS, phase: "active", ...status } }); });

beforeEach(() => {
  invoke.mockReset().mockResolvedValue(undefined);
  useCollabStore.setState({ status: IDLE_STATUS, dialogOpen: false, panelOpen: false, following: null, marks: {} });
});

it("stays out of the way without a session", () => {
  const { container } = render(<CollabPeople />);
  expect(container.childElementCount).toBe(0);
});

it("lets the host hand out the code, change roles, take back and remove", async () => {
  render(<CollabPeople />);
  show({ role: "host", you: 0, code: "ABCD-EFGH-JKMN-PQRS", codeSeconds: 600, participants: [person(0, "Anna"), person(1, "Ben"), person(2, "Cem", { connected: false, left: true })] });
  await userEvent.click(screen.getByRole("button", { name: "Gemeinsame Sitzung, 2 Personen" }));
  expect(await screen.findByText("ABCD-EFGH-JKMN-PQRS")).toBeTruthy();
  expect(screen.getByText("Anna (du)")).toBeTruthy();
  expect(screen.getByText("ist gegangen")).toBeTruthy();
  expect(screen.getAllByRole("combobox")).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "Entfernen" }));
  expect(invoke).toHaveBeenCalledWith("collab_remove", { id: 1 });
  await userEvent.click(screen.getAllByRole("button", { name: "Änderungen zurücknehmen" })[1]);
  expect(invoke).toHaveBeenCalledWith("collab_take_back", { id: 2 });
  invoke.mockRejectedValueOnce("Diese Sitzung hast du nicht gestartet.");
  await userEvent.click(screen.getByRole("button", { name: "Sitzung beenden" }));
  expect((await screen.findByRole("alert")).textContent).toContain("nicht gestartet");
});

it("offers a new code once the old one is used up", async () => {
  render(<CollabPeople />);
  show({ role: "host", participants: [person(0, "Anna")] });
  act(() => { useCollabStore.setState({ panelOpen: true }); });
  await userEvent.click(await screen.findByRole("button", { name: "Neuer Code" }));
  expect(invoke).toHaveBeenCalledWith("collab_invite");
});

it("shows a guest who is there, without the host's controls, and lets it follow", async () => {
  render(<CollabPeople />);
  show({ role: "guest", you: 1, mayEdit: false, participants: [person(0, "Anna"), person(1, "Ben", { role: "watch" })] });
  act(() => { useCollabStore.setState({ panelOpen: true }); });
  expect(await screen.findByText(/Du siehst zu/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Entfernen" })).toBeNull();
  expect(screen.queryByRole("combobox")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Folgen" }));
  expect(useCollabStore.getState()).toMatchObject({ following: 0, panelOpen: false });
  await waitFor(() => expect(screen.queryByText("Gemeinsame Sitzung")).toBeNull());
});
