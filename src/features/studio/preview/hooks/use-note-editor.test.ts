import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { initialStudioData } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import { useNoteEditor } from "./use-note-editor";

const notesOf = (chat: string) => useStudioStore.getState().drafts[chat]?.notes.map((note) => note.text);

beforeEach(() => useStudioStore.setState({ ...initialStudioData(), activeThreadId: "links", beside: { thread: "rechts", project: null, side: "right" } }));

function writing() {
  const editor = renderHook(() => useNoteEditor({ comp: 1, onSeek: () => {} }));
  act(() => editor.result.current.start({ from: 1, to: null }));
  act(() => editor.result.current.change({ text: "Hier ruhiger" }));
  return editor;
}

it("keeps an open note for the chat it was written in when the other chat takes the focus", () => {
  const editor = writing();
  act(() => useStudioStore.getState().focusBeside());
  act(() => editor.result.current.finish());
  expect(notesOf("links")).toEqual(["Hier ruhiger"]);
  expect(notesOf("rechts")).toBeUndefined();
});

it("does not lose an open note when the video disappears, but drops a cancelled one", () => {
  writing().unmount();
  expect(notesOf("links")).toEqual(["Hier ruhiger"]);
  const cancelled = writing();
  act(() => cancelled.result.current.cancel());
  cancelled.unmount();
  expect(notesOf("links")).toHaveLength(1);
});
