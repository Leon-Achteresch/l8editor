import { expect, it } from "vitest";
import { withRecentImages } from "./recent-images";
import type { ChatMessage } from "../types/ai-chat";

const preview = (id: string): ChatMessage => ({ role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "{}", image: `png-${id}` }] });

it("keeps only the newest images and leaves the rest of the history untouched", () => {
  const history: ChatMessage[] = [{ role: "user", content: [{ type: "text", text: "Prüfen" }] }, preview("a"), preview("b"), preview("c")];
  const sent = withRecentImages(history);
  expect(sent.map((message) => message.content[0])).toEqual([
    { type: "text", text: "Prüfen" },
    { type: "tool_result", tool_use_id: "a", content: "{}" },
    { type: "tool_result", tool_use_id: "b", content: "{}", image: "png-b" },
    { type: "tool_result", tool_use_id: "c", content: "{}", image: "png-c" },
  ]);
  expect(history[1]?.content[0]).toHaveProperty("image", "png-a");
});
