import { expect, it } from "vitest";
import { cpuBetween, memoryOf, processTree } from "./process-tree.mjs";

const MB = 2 ** 20;
const SECOND = 10_000_000;
const entry = (pid, parent, name, role, cpuSeconds, privateMb) => ({ pid, parent, name, role, cpu: cpuSeconds * SECOND, private: privateMb * MB, committed: privateMb * 2 * MB, working: privateMb * 3 * MB });
const snapshot = (at, idle, appSeconds, pageSeconds) => ({ at: at * SECOND, idle: idle * SECOND, stamp: at * SECOND, processes: [
  entry(12, 11, "msedgewebview2.exe", "renderer", pageSeconds, 80),
  entry(10, 1, "editor.exe", "", appSeconds, 40),
  entry(11, 10, "msedgewebview2.exe", "", 0, 20),
  entry(99, 1, "msedgewebview2.exe", "renderer", 500, 900),
] });

it("finds helper processes at any depth and ignores those of other apps", () => {
  expect(processTree(snapshot(0, 0, 0, 0), "editor.exe").map(({ pid }) => pid).sort()).toEqual([10, 11, 12]);
  expect(processTree(snapshot(0, 0, 0, 0), "other.exe")).toEqual([]);
});

it("adds up memory and names the largest part first", () => {
  const memory = memoryOf(processTree(snapshot(0, 0, 0, 0), "editor.exe"));
  expect(memory).toMatchObject({ privateMb: 140, committedMb: 280, workingMb: 420 });
  expect(memory.parts).toEqual([{ name: "renderer", privateMb: 80 }, { name: "app", privateMb: 40 }, { name: "browser", privateMb: 20 }]);
});

it("reports processor time as a share of one core next to the load of the whole machine", () => {
  const load = cpuBetween(snapshot(100, 1000, 5, 1), snapshot(160, 1045, 5.3, 1.6), "editor.exe");
  expect(load.percentOfCore).toBeCloseTo(1.5);
  expect(load.machinePercent).toBe(25);
});
