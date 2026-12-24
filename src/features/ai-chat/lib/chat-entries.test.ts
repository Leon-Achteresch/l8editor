import { expect, it } from "vitest";
import { chatEntries } from "./chat-entries";
import { CANCELLED, CHANGED_NOTE, STOPPED_NOTE } from "./chat-notes";
import { messagesToKeep, withChangedNote, withUndoStates } from "./chat-undo";
import { historyAfter } from "./finished-turn";
import { toolDetail, toolLabel } from "./tool-labels";
import type { ChatMessage, ToolUseBlock } from "../types/ai-chat";

const call = (id: string, name = "get_comp"): ToolUseBlock => ({ type: "tool_use", id, name, input: {} });
const assistant = (...content: ChatMessage["content"]): ChatMessage => ({ role: "assistant", content });
const user = (...content: ChatMessage["content"]): ChatMessage => ({ role: "user", content });

it("joins steps across messages, keeps cards apart and places the undo after its answer", () => {
  const messages = [
    user({ type: "text", text: "Los" }),
    assistant({ type: "text", text: "Ich lese." }, call("a")),
    user({ type: "tool_result", tool_use_id: "a", content: "{}" }),
    assistant(call("b"), { type: "text", text: "  " }, call("c")),
    user({ type: "tool_result", tool_use_id: "b", content: "{}" }),
    assistant(call("d", "draft_issue")),
  ];
  const entries = chatEntries(messages, [{ id: "answer", end: 5, undone: false }], "Noch");
  expect(entries.map((entry) => entry.kind)).toEqual(["user", "text", "steps", "card", "undo", "text"]);
  expect(entries[0]).toMatchObject({ text: "Los" });
  expect(entries[2]).toMatchObject({ calls: [{ id: "a" }, { id: "b" }, { id: "c" }] });
  expect(new Set(entries.map((entry) => entry.key)).size).toBe(entries.length);
});

const text = (words: string) => ({ type: "text" as const, text: words });

it("marks answers as taken back or there again without touching the messages", () => {
  const conversation = {
    messages: [user(text("A")), assistant(text("Fertig A.")), user(text("B")), assistant(text("Fertig B."))],
    pendingResults: [], project: null, local: false, stale: false,
    answers: [{ id: "first", end: 1, undone: false }, { id: "second", end: 3, undone: false }],
  };
  const undone = withUndoStates(conversation, { first: true, fremd: true });
  expect(undone).toEqual({ ...conversation, stale: true, answers: [{ id: "first", end: 1, undone: true }, conversation.answers[1]] });
  expect(chatEntries(undone.messages, undone.answers).map((entry) => entry.kind)).toEqual(["user", "text", "undo", "user", "text", "undo"]);
  expect(chatEntries(messagesToKeep(undone), []).map((entry) => entry.kind)).toEqual(["user", "text", "note", "user", "text"]);
  expect(messagesToKeep(conversation)).toEqual(conversation.messages);
  expect(withUndoStates(undone, { first: true })).toBe(undone);
  expect(withUndoStates(undone, { first: false }).answers).toEqual(conversation.answers);
  expect(withUndoStates(conversation, {})).toBe(conversation);
});

it("puts the hint for the AI behind the tool results, once, and keeps it out of the chat", () => {
  const left = { type: "tool_result" as const, tool_use_id: "d", content: "Verworfen" };
  const asked = [user(text("A")), assistant(call("d", "draft_issue")), user(left, text("Weiter"))];
  expect(messagesToKeep({ messages: asked, pendingResults: [], local: false, project: null, stale: true, answers: [{ id: "first", end: 1, undone: true }] })).toEqual(asked);
  const noted = withChangedNote(asked);
  expect(noted[2].content).toEqual([left, text(CHANGED_NOTE), text("Weiter")]);
  expect(withChangedNote(noted)).toBe(noted);
  expect(withChangedNote(asked.slice(0, 2))).toEqual(asked.slice(0, 2));
  expect(chatEntries(noted, []).at(-1)).toMatchObject({ kind: "user", text: "Weiter", report: false });
});

it("answers left-over calls when an answer is stopped so the history stays valid", () => {
  const left = { type: "tool_result" as const, tool_use_id: "a", content: "Nicht ausgeführt", is_error: true };
  expect(historyAfter([user(text("A"))], { messages: [assistant(call("a"))], pendingResults: [left], undoable: true, projectEpoch: null, error: CANCELLED })).toEqual({
    messages: [user(text("A")), assistant(call("a")), user(left, text(STOPPED_NOTE))], pendingResults: [],
  });
});

it("keeps the key of streamed text when it becomes a message", () => {
  const before = chatEntries([user({ type: "text", text: "Los" })], [], "Halb");
  const after = chatEntries([user({ type: "text", text: "Los" }), assistant({ type: "text", text: "Halb fertig" })], []);
  expect(after.at(-1)?.key).toBe(before.at(-1)?.key);
});

it("shows attached images even without text", () => {
  expect(chatEntries([user({ type: "image", media_type: "image/png", data: "AA==" })], [])).toMatchObject([{ kind: "user", text: "", images: [{ data: "AA==" }] }]);
});

it("names tools in plain words and details the commands", () => {
  expect(toolLabel("command_batch")).toBe("Mehrere Schritte ausführen");
  expect(toolLabel("neu")).toBe("neu");
  expect(toolDetail({ steps: [{ id: "comp.new" }, { command: "layer.newText" }, null] })).toBe("Neue Komposition, Textebene");
  expect(toolDetail({ steps: [{ id: "layer.timing" }, { id: "layer.timing" }, { id: "neu.befehl" }] })).toBe("Zeit der Ebene ändern, neu.befehl");
  expect(toolDetail({ effect: "Glow" })).toBe("Glow");
  expect(toolDetail({ path: "transform/opacity" })).toBe("Deckkraft");
  expect(toolDetail({ path: "text/sourceText" })).toBe("Textinhalt");
  expect(toolDetail({ path: "effects/#1/unbekannt" })).toBe("effects/#1/unbekannt");
  expect([toolDetail(null), toolDetail("x"), toolDetail({ steps: [] }), toolDetail({ id: 3 })]).toEqual([null, null, null, null]);
});
