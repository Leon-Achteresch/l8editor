import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFrameTask } from "./frame-task";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it("runs only the latest request once per animation frame", () => {
  const frame = createFrameTask();
  const run = vi.fn();
  for (const value of [1, 2, 3]) frame.request(() => run(value));
  expect(run).not.toHaveBeenCalled();
  vi.advanceTimersToNextFrame();
  expect(run.mock.calls).toEqual([[3]]);
  frame.request(() => run(4));
  vi.advanceTimersToNextFrame();
  expect(run.mock.calls).toEqual([[3], [4]]);
});

it("forgets a cancelled request and accepts the next one", () => {
  const frame = createFrameTask();
  const run = vi.fn();
  frame.request(() => run(1));
  frame.cancel();
  frame.request(() => run(2));
  vi.advanceTimersToNextFrame();
  vi.advanceTimersToNextFrame();
  expect(run.mock.calls).toEqual([[2]]);
});
