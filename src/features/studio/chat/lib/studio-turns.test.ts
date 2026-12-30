import { expect, it } from "vitest";
import { STOPPED_NOTE } from "@/features/ai-chat/lib/chat-notes";
import type { ChatMessage, ContentBlock } from "@/features/ai-chat/types/ai-chat";
import { restoredNote } from "../../lib/studio-messages";
import type { StudioVersion } from "../../types/studio-thread";
import { currentVersion, finishedTurns, resultsOf, turnChunks, turnModel } from "./studio-turns";

const ask = (...content: ContentBlock[]): ChatMessage => ({ role: "user", content });
const text = (value: string): ContentBlock => ({ type: "text", text: value });
const say = (...content: ContentBlock[]): ChatMessage => ({ role: "assistant", content });
const use = (id: string, name: string, input: unknown = {}): ContentBlock => ({ type: "tool_use", id, name, input });
const done = (id: string, content = "{}"): ContentBlock => ({ type: "tool_result", tool_use_id: id, content });
const version = (id: string, number: number, end: number): StudioVersion => ({ id, number, end, createdAt: 1, image: null });
const turnsOf = (messages: ChatMessage[], versions: StudioVersion[] = []) => finishedTurns({ transcript: { messages, pendingResults: [], local: false }, answers: [], versions }, turnChunks(messages));

const WORK = [ask(text("Los")), say(text("Ich schaue."), use("a", "look")), ask(done("a")), say(use("t", "tasks")), ask(done("t")), say(use("b", "export_video")), ask(done("b", "{\"path\":\"C:/a.mp4\",\"bytes\":5}")), say(text("Fertig."))];

it("folds everything before the last step and shows the result", () => {
  const [turn] = turnsOf(WORK);
  expect(turn.request?.text).toBe("Los");
  expect(turn.items.map((item) => item.kind)).toEqual(["work", "text", "export"]);
  const work = turn.items[0];
  expect(work.kind === "work" && work.entries.map((entry) => entry.kind)).toEqual(["say", "step", "step"]);
});

it("keeps the order while the answer still runs", () => {
  const chunk = turnChunks(WORK.slice(0, 3))[0];
  const turn = turnModel(chunk, resultsOf(chunk.messages, []), true, "Gleich");
  expect(turn.items.map((item) => item.kind)).toEqual(["text", "work", "text"]);
});

it("hides the raw context and shows notes in plain words", () => {
  const context = { media: [], styles: [], layers: [], notes: [{ id: "n", comp: 1, from: 1, to: null, x: null, y: null, text: "hier" }] };
  const turns = turnsOf([ask(text(`Studio-Kontext:\n${JSON.stringify(context)}`), text("Größer")), say(use("a", "look")), ask(done("a"), text(STOPPED_NOTE)), ask(text(restoredNote(2)))]);
  expect(turns).toHaveLength(2);
  expect(turns[0].request).toMatchObject({ text: "Größer", context: { notes: [{ text: "hier" }] } });
  expect(turns[0].items.at(-1)).toMatchObject({ kind: "note", text: "Gestoppt" });
  expect(turns[1]).toMatchObject({ request: null, items: [{ kind: "note", text: "Version 2 zurückgeholt" }] });
});

it("starts a new part after an answered question without an empty bubble", () => {
  const turns = turnsOf([ask(text("Los")), say(use("q", "ask_user", { questions: [] })), ask(done("q", "Format?: Hoch")), say(text("Gut."))]);
  expect(turns).toHaveLength(2);
  expect(turns[0].items[0]).toMatchObject({ kind: "card", result: { content: "Format?: Hoch" } });
  expect(turns[1].request).toBeNull();
});

it("knows which version is on the screen, also after going back", () => {
  const messages = [ask(text("Eins")), say(text("A")), ask(text("Zwei")), say(text("B"))];
  const versions = [version("v1", 1, 2), version("v2", 2, 4)];
  const now = (all: ChatMessage[], list: StudioVersion[]) => currentVersion({ transcript: { messages: all, pendingResults: [], local: false }, versions: list });
  expect(turnsOf(messages, versions).map((turn) => turn.versions.map(({ id }) => id))).toEqual([["v1"], ["v2"]]);
  expect(now(messages, versions)).toBe("v2");
  const restored = [...messages, ask(text(restoredNote(1)))];
  expect(now(restored, [...versions, version("s", 3, 4)])).toBe("v1");
  expect(now([...restored, ask(text("Drei")), say(text("C"))], [...versions, version("v4", 4, 7)])).toBe("v4");
});
