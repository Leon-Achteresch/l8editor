import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { useStudioStore } from "../lib/studio-store";
import { showStudio } from "../test/studio-samples";
import type { StudioNote } from "../types/studio-context";
import { useNoteEditor } from "./hooks/use-note-editor";
import { StudioNoteBar } from "./StudioNoteBar";

const onSeek = vi.fn();
const NOTE: StudioNote = { id: "eins", comp: 1, from: 2, to: 4, x: 100, y: 50, text: "Kürzer" };

function Bar() {
  const editor = useNoteEditor({ comp: 1, onSeek });
  const all = useStudioStore((state) => state.draft.notes);
  return <StudioNoteBar editor={editor} notes={all.filter((note) => note.comp === 1)} numbers={new Map(all.map((note, index) => [note.id, index + 1]))} time={3} duration={10} frameRate={25} disabled={false} />;
}

const notes = () => useStudioStore.getState().draft.notes;
const track = () => {
  const element = document.querySelector(".studio-note-track");
  if (!element) throw new Error("Note track missing");
  return element;
};
const press = (from: number, to = from) => {
  fireEvent.pointerDown(track(), { pointerId: 1, button: 0, clientX: from });
  if (to !== from) fireEvent.pointerMove(track(), { pointerId: 1, clientX: to });
  fireEvent.pointerUp(track(), { pointerId: 1, clientX: to });
};

beforeEach(() => {
  onSeek.mockClear();
  showStudio([]);
  const bounds = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("studio-note-track") ? new DOMRect(0, 0, 1000, 30) : bounds.call(this);
  });
});

it("adds a note for a clicked moment and shows that moment", async () => {
  const user = userEvent.setup();
  render(<Bar />);
  press(250);
  expect(onSeek).toHaveBeenCalledExactlyOnceWith(2.52);
  await user.type(await screen.findByRole("textbox", { name: "Notiz" }), "Ruhiger{Enter}");
  expect(notes()).toEqual([{ id: expect.any(String), comp: 1, from: 2.52, to: null, x: null, y: null, text: "Ruhiger" }]);
  expect(await screen.findByRole("button", { name: "Notiz 1, 0:02,5: Ruhiger" })).toBeTruthy();
});

it("adds a range dragged in either direction and keeps typed text on an outside click", async () => {
  const user = userEvent.setup();
  render(<><Bar /><p>Daneben</p></>);
  press(800, 200);
  expect(onSeek).toHaveBeenCalledWith(2);
  await user.type(await screen.findByRole("textbox", { name: "Notiz" }), "Schneller");
  await user.click(screen.getByText("Daneben"));
  expect(notes()).toMatchObject([{ from: 2, to: 8, text: "Schneller" }]);
});

it("discards an empty note and a note cancelled with Escape", async () => {
  const user = userEvent.setup();
  render(<Bar />);
  press(500);
  const field = await screen.findByRole("textbox", { name: "Notiz" });
  expect(screen.getByRole("button", { name: "Notiz hinzufügen" })).toHaveProperty("disabled", true);
  await user.type(field, "Doch nicht{Escape}");
  expect(notes()).toEqual([]);
});

it("adds a note at the playhead without a pointer", async () => {
  const user = userEvent.setup();
  render(<Bar />);
  await user.click(screen.getByRole("button", { name: "Notiz an dieser Stelle" }));
  await user.type(await screen.findByRole("textbox", { name: "Notiz" }), "Hier{Enter}");
  expect(notes()).toMatchObject([{ from: 3, to: null }]);
});

it("edits, unpins and removes an existing note", async () => {
  const user = userEvent.setup();
  useStudioStore.getState().addNote(NOTE);
  render(<Bar />);
  await user.click(screen.getByRole("button", { name: "Notiz 1, 0:02,0 – 0:04,0: Kürzer" }));
  await user.click(await screen.findByRole("button", { name: "Bildstelle entfernen" }));
  const field = screen.getByRole("textbox", { name: "Notiz" });
  await user.clear(field);
  await user.type(field, "Länger");
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(notes()).toEqual([{ ...NOTE, x: null, y: null, text: "Länger" }]);
  await user.click(screen.getByRole("button", { name: /^Notiz 1,/ }));
  await user.click(await screen.findByRole("button", { name: "Notiz entfernen" }));
  expect(notes()).toEqual([]);
});

it("moves a note and changes its range with the arrow keys", () => {
  useStudioStore.getState().addNote(NOTE);
  render(<Bar />);
  const marker = () => screen.getByRole("button", { name: /^Notiz 1,/ });
  fireEvent.keyDown(marker(), { key: "ArrowRight" });
  expect(notes()[0]).toMatchObject({ from: 2.04, to: 4.04 });
  fireEvent.keyDown(marker(), { key: "ArrowLeft", shiftKey: true });
  expect(notes()[0]).toMatchObject({ from: 2.04, to: 4 });
});

it("shows only notes of the open composition but keeps their numbers", () => {
  useStudioStore.getState().addNote({ ...NOTE, id: "fremd", comp: 2 });
  useStudioStore.getState().addNote(NOTE);
  render(<Bar />);
  expect(screen.getAllByRole("button", { name: /^Notiz \d/ }).map((marker) => marker.textContent)).toEqual(["2"]);
});
