import { expect, it } from "vitest";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { LOST_IMAGE } from "./studio-messages";
import { savedThread } from "./studio-saved-thread";

const image = { type: "image" as const, media_type: "image/jpeg", data: "A".repeat(50_000) };
const queued = (id: string, state: StudioQueuedMessage["state"]): StudioQueuedMessage => ({
  id, state, kind: "message", queuedAt: 1, call: null, text: id, context: { media: [], notes: [], styles: [], layers: [], skills: [], fonts: [] }, images: [image], files: [], plan: false, provider: null, reference: { text: "Vorlage", image },
});
const thread: StudioThread = {
  id: "t", project: null, title: "T", createdAt: 1, updatedAt: 1, archived: false, unread: false, pinned: false, order: null, parent: null,
  transcript: {
    messages: [{ role: "user", content: [image, { type: "text", text: "Los" }] }, { role: "assistant", content: [{ type: "tool_use", id: "a", name: "look", input: {} }] }, { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "{}", image: image.data }] }],
    pendingResults: [{ type: "tool_result", tool_use_id: "b", content: "{}", image: image.data }], local: false,
  },
  queue: [], versions: [{ id: "v", number: 1, createdAt: 1, end: 3, image: `data:image/jpeg;base64,${image.data}` }], answers: [],
};

it("sends no picture the backend would drop, but keeps a sign that one was there", () => {
  const saved = savedThread(thread);
  expect(JSON.stringify(saved).length).toBeLessThan(1_500);
  expect(saved.transcript.messages[0].content).toEqual([{ type: "text", text: LOST_IMAGE }, { type: "text", text: "Los" }]);
  expect(saved.versions[0]).toMatchObject({ id: "v", end: 3 });
  expect(thread.transcript.messages[0].content[0]).toBe(image);
});

it("keeps the pictures of messages that still wait", () => {
  const { queue } = savedThread({ ...thread, queue: [queued("läuft", "running"), queued("wartet", "planned"), queued("ruht", "stopped")] });
  expect(queue.map((message) => [message.images.length, message.reference !== null])).toEqual([[0, false], [1, true], [1, true]]);
});
