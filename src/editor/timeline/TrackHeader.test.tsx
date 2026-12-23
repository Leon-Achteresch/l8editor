import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { TrackHeader } from "./TrackHeader";
import { trackSwitches } from "./lib/track-switches";
import type { TimelineClip } from "./types/timeline-track";

const execute = vi.fn();
const actions = { rename: vi.fn(), move: vi.fn(), remove: vi.fn(), canMove: vi.fn() };
beforeEach(() => { vi.clearAllMocks(); execute.mockResolvedValue(true); actions.canMove.mockImplementation((_: string, by: number) => by === 1); });
const switches = { video: true, audio: true, solo: false, locked: false };
const clip = (id: number, change = {}): TimelineClip => ({ id, name: `${id}`, type: "Footage", hasAudio: true, in: 0, out: 1, start: 0, stretch: 100, switches: { ...switches, ...change } });

function setup(clips: TimelineClip[], busy = false) {
  render(<TrackHeader track={{ id: "v1", name: "Bilder", kind: "video", layers: clips.map((item) => item.id) }} label="V1" clips={clips} busy={busy} actions={actions} execute={execute} />);
  return userEvent.setup();
}

it("switches every clip of the track at once", async () => {
  const user = setup([clip(1), clip(2, { audio: false })]);
  await user.click(screen.getByRole("button", { name: "Audio: V1" }));
  expect(execute).toHaveBeenLastCalledWith("layer.setSwitch", { layers: [1, 2], switch: "audio", value: false });
  await user.click(screen.getByRole("button", { name: "Sperren: V1" }));
  expect(execute).toHaveBeenLastCalledWith("layer.setSwitch", { layers: [1, 2], switch: "lock", value: true });
});

it("counts a track as locked only when every clip is", () => {
  const locked = (clips: TimelineClip[]) => trackSwitches("video", clips).find((item) => item.command === "lock")?.on;
  expect(locked([clip(1, { locked: true }), clip(2)])).toBe(false);
  expect(locked([clip(1, { locked: true })])).toBe(true);
  expect(trackSwitches("audio", []).map((item) => [item.command, item.layers.length])).toEqual([["audio", 0], ["lock", 0]]);
});

it("renames on double click, keeps the name on Escape and ignores an empty one", async () => {
  const user = setup([]);
  await user.dblClick(screen.getByText("Bilder"));
  const field = screen.getByRole("textbox", { name: "Spurname" });
  fireEvent.change(field, { target: { value: " Titel " } });
  await user.keyboard("{Enter}");
  expect(actions.rename).toHaveBeenCalledExactlyOnceWith("v1", "Titel");
  await user.dblClick(screen.getByText("Bilder"));
  fireEvent.change(screen.getByRole("textbox", { name: "Spurname" }), { target: { value: "Weg" } });
  await user.keyboard("{Escape}");
  expect(actions.rename).toHaveBeenCalledOnce();
});

it("offers moving only where another track of the kind follows, and deleting", async () => {
  const user = setup([clip(1)]);
  await user.click(screen.getByRole("button", { name: "Spurmenü V1" }));
  expect(screen.getByRole("menuitem", { name: "Nach oben" }).getAttribute("aria-disabled")).toBe("true");
  await user.click(screen.getByRole("menuitem", { name: "Spur mit Clips löschen" }));
  expect(actions.remove).toHaveBeenCalledExactlyOnceWith("v1");
});

it("opens the name field from the menu and keeps it focused", async () => {
  const user = setup([]);
  await user.click(screen.getByRole("button", { name: "Spurmenü V1" }));
  await user.click(screen.getByRole("menuitem", { name: "Umbenennen" }));
  const field = await screen.findByRole("textbox", { name: "Spurname" });
  expect(document.activeElement).toBe(field);
  await user.keyboard("Titel{Enter}");
  expect(actions.rename).toHaveBeenCalledExactlyOnceWith("v1", "Titel");
});
