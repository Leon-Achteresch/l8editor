import { expect, it } from "vitest";
import { chatEntries } from "./chat-entries";
import { withUndone } from "./chat-undo";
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

it("places the note right after its answer and moves later answers along", () => {
  const conversation = {
    messages: [user({ type: "text", text: "A" }), assistant(call("a")), user({ type: "text", text: "B" }), assistant(call("b"))],
    pendingResults: [], project: null, generation: 1,
    answers: [{ id: "first", end: 1, undone: false }, { id: "second", end: 3, undone: false }],
  };
  const undone = withUndone(conversation, "first");
  expect(chatEntries(undone.messages, undone.answers).map((entry) => entry.kind)).toEqual(["user", "steps", "note", "user", "steps", "undo"]);
  expect(undone.answers).toEqual([{ id: "second", end: 4, undone: false }]);
  expect(withUndone(conversation, "unbekannt")).toBe(conversation);
});

it("keeps an open card answerable when its answer is taken back", () => {
  const conversation = { messages: [user({ type: "text", text: "A" }), assistant(call("d", "draft_issue"))], pendingResults: [], project: null, generation: 1, answers: [{ id: "first", end: 1, undone: false }] };
  const undone = withUndone(conversation, "first");
  expect(undone.messages).toBe(conversation.messages);
  expect(undone.answers).toEqual([{ id: "first", end: 1, undone: true }]);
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
  expect(toolDetail({ steps: [{ id: "comp.new" }, { command: "layer.newText" }, null] })).toBe("comp.new, layer.newText");
  expect(toolDetail({ effect: "Glow" })).toBe("Glow");
  expect(toolDetail({ path: "transform/opacity" })).toBe("transform/opacity");
  expect([toolDetail(null), toolDetail("x"), toolDetail({ steps: [] }), toolDetail({ id: 3 })]).toEqual([null, null, null, null]);
});
