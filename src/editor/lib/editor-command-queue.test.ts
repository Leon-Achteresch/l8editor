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
