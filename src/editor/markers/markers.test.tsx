import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { MarkersDialog } from "./MarkersDialog";
import { TimelineMarkers } from "./TimelineMarkers";
import { crowdedMarkers } from "./lib/crowded-markers";
import { youtubeChapters } from "./lib/chapters";
import type { CompMarker } from "./types/markers";
import type { EditorToolProps } from "../tools/types/editor-tool";

const execute = vi.fn();
beforeEach(() => { execute.mockReset().mockResolvedValue(true); });
const marker = (index: number, time: number, comment: string, label = "Red"): CompMarker => ({ index, time, duration: 0, comment, label });

it("turns named markers into chapters and leaves beats out", () => {
  const chapters = youtubeChapters([marker(0, 0.4, "Hallo"), marker(1, 12, "Takt", "Aqua"), marker(2, 65.98, "Teil 2\nNotiz"), marker(3, 130, "Ende")], 200);
  expect(chapters).toEqual({ text: "00:00 Hallo\n01:05 Teil 2\n02:10 Ende", count: 3, problem: null });
});

it("starts at zero, uses hours for long videos and names what YouTube refuses", () => {
  expect(youtubeChapters([marker(0, 3700, "Finale")], 4000)).toEqual({ text: "0:00:00 Start\n1:01:40 Finale", count: 2, problem: "YouTube zeigt Kapitel erst ab 3 Einträgen." });
  expect(youtubeChapters([marker(0, 0, "A"), marker(1, 5, "B"), marker(2, 30, "C")], 60).problem).toContain("10 Sekunden");
  expect(youtubeChapters([marker(0, 5, " "), marker(1, 90, "Zu spät")], 60).problem).toContain("Namen");
});

function timeline(markers: CompMarker[]) {
  render(<TimelineMarkers markers={markers} comp={3} duration={10} frameRate={25} busy={false} execute={execute} />);
  return userEvent.setup();
}

it("jumps to a marker and edits it after a double click", async () => {
  const user = timeline([marker(0, 2, "Intro"), marker(1, 4, "")]);
  const intro = screen.getByRole("button", { name: "Intro, 00:00:02:00" });
  await user.click(intro);
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { comp: 3, time: 2 });
  await user.dblClick(intro);
  const form = await screen.findByRole("dialog", { name: "Marker bearbeiten" });
  fireEvent.change(within(form).getByRole("textbox", { name: "Name" }), { target: { value: " Anfang " } });
  await user.click(within(form).getByRole("button", { name: "Übernehmen" }));
  expect(execute).toHaveBeenLastCalledWith("markers.set", { comp: 3, index: 0, comment: "Anfang", label: "Red" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("opens the editor with F2 and deletes a marker", async () => {
  const user = timeline([marker(0, 2, "Intro"), marker(1, 4, "")]);
  screen.getByRole("button", { name: "Marker, 00:00:04:00" }).focus();
  await user.keyboard("{F2}");
  await user.click(await screen.findByRole("button", { name: "Marker löschen" }));
  expect(execute).toHaveBeenLastCalledWith("markers.delete", { comp: 3, index: 1 });
});

it("lists markers and copies the chapters", async () => {
  const comp: EditorToolProps["comp"] = { id: 3, name: "Film", width: 10, height: 10, duration: 60, frameRate: 25, layers: [], markers: [marker(0, 0, "Eins"), marker(1, 20, "Zwei"), marker(2, 40, "Drei"), marker(3, 41, "Takt", "Aqua")] };
  const user = userEvent.setup();
  render(<MarkersDialog comp={comp} project={{ path: null, dirty: false, time: 0, selectedLayers: [], items: [] }} busy={false} execute={execute} onClose={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: /Zwei/ }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { comp: 3, time: 20 });
  expect(screen.queryByText("Takt")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Kapitel kopieren" }));
  expect(await screen.findByText(/3 Kapitel kopiert/)).toBeTruthy();
  expect(await navigator.clipboard.readText()).toBe("00:00 Eins\n00:20 Zwei\n00:40 Drei");
});

it("drops labels that would run into the next marker", () => {
  const beats = [marker(0, 0, "Takt"), marker(1, 0.5, "Takt"), marker(2, 5, "Kapitel")];
  expect([...crowdedMarkers(beats, 30)]).toEqual([0]);
  expect(crowdedMarkers(beats, 100).size).toBe(0);
});
