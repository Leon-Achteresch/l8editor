import { expect, it, vi } from "vitest";
import { createEditorCommandQueue } from "./editor-command-queue";

it("serializes edits and coalesces only adjacent pending seeks without dropping writes", async () => {
  let release: (value: boolean) => void = () => {};
  const run = vi.fn().mockImplementationOnce(() => new Promise<boolean>((resolve) => { release = resolve; })).mockResolvedValue(true);
  const execute = createEditorCommandQueue(run);
  const results = [execute("prop.set", { value: 1 }), execute("time.set", { comp: 1, time: 1 }), execute("time.set", { comp: 1, time: 2 }), execute("file.save"), execute("time.set", { comp: 1, time: 3 })];
  expect(run).toHaveBeenCalledTimes(1);
  release(true);
  expect(await Promise.all(results)).toEqual([true, true, true, true, true]);
  expect(run.mock.calls).toEqual([["prop.set", { value: 1 }], ["time.set", { comp: 1, time: 2 }], ["file.save", {}], ["time.set", { comp: 1, time: 3 }]]);
});

it("continues after a rejected operation and isolates composition-specific seeks", async () => {
  const run = vi.fn().mockRejectedValueOnce(new Error("Failed")).mockResolvedValue(true);
  const execute = createEditorCommandQueue(run);
  const first = execute("prop.set");
  const second = execute("time.set", { comp: 1, time: 1 });
  const third = execute("time.set", { comp: 2, time: 2 });
  await expect(first).rejects.toThrow("Failed");
  expect(await second).toBe(true);
  expect(await third).toBe(true);
  expect(run).toHaveBeenCalledTimes(3);
});

it("does not replay an old queued edit after the project was replaced", async () => {
  let generation = 0;
  let finishOpen = () => {};
  const opening = new Promise<void>((resolve) => { finishOpen = resolve; });
  const run = vi.fn(async (command: string) => {
    if (command === "file.open") { await opening; generation += 1; }
    return true;
  });
  const execute = createEditorCommandQueue(run, () => generation);
  const opened = execute("file.open");
  const oldEdit = execute("prop.set", { comp: 1, layer: 2, value: 42 });
  finishOpen();
  expect(await opened).toBe(true);
  expect(await oldEdit).toBe(false);
  expect(run).toHaveBeenCalledOnce();
  expect(await execute("comp.new")).toBe(true);
});


it("waits until all pending writes settle, including after a failure", async () => {
  let finish: (value: boolean) => void = () => {};
  const run = vi.fn().mockImplementationOnce(() => new Promise<boolean>((resolve) => { finish = resolve; })).mockRejectedValueOnce(new Error("Rejected"));
  const queue = createEditorCommandQueue(run);
  const first = queue("prop.set");
  const second = queue("prop.set").catch(() => false);
  let settled = false;
  const idle = queue.whenIdle().then(() => { settled = true; });
  await Promise.resolve(); expect(settled).toBe(false);
  finish(true); await Promise.all([first, second, idle]);
  expect(settled).toBe(true);
  await queue.whenIdle();
});

it("retains queued edits when a failed project replacement retains its generation", async () => {
  const run = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const queue = createEditorCommandQueue(run, () => 4);
  expect(await Promise.all([queue("file.open"), queue("prop.set", { value: 42 })])).toEqual([false, true]);
  expect(run).toHaveBeenCalledTimes(2);
});

it("keeps at most one refresh waiting, however fast others change the project", async () => {
  let release: (value: boolean) => void = () => {};
  const run = vi.fn().mockImplementationOnce(() => new Promise<boolean>((resolve) => { release = resolve; })).mockResolvedValue(true);
  const queue = createEditorCommandQueue(run);
  const refreshes = Array.from({ length: 30 }, () => queue("project.summary"));
  release(true);
  expect(await Promise.all(refreshes)).toEqual(Array(30).fill(true));
  expect(run).toHaveBeenCalledTimes(2);
});
