// @vitest-environment node
import { describe, expect, it } from "vitest";
import { retryDecision } from "./unassigned-jobs.mjs";

const run = { status: "completed", conclusion: "failure" };
const lost = { id: 1, name: "macos-arm64", conclusion: "cancelled", runner_id: 0, steps: [] };
const passed = { id: 2, name: "windows-x64", conclusion: "success", runner_id: 5, steps: [{}] };
const annotations = { 1: ["The job was not acquired by Runner of type hosted even after multiple attempts"] };

describe("jobs that never got a machine", () => {
  it("run again when nothing else failed", () => {
    expect(retryDecision({ run, jobs: [lost, passed], annotations })).toEqual({ action: "retry", jobs: ["macos-arm64"] });
  });
  it("stop after the last allowed attempt", () => {
    const decide = (run_attempt) => retryDecision({ run: { ...run, run_attempt }, jobs: [lost], annotations, maxAttempts: 9 }).action;
    expect([decide(8), decide(9), decide(10)]).toEqual(["retry", "stop", "stop"]);
  });
  it("wait while the run is still going and stop once it succeeded", () => {
    expect(retryDecision({ run: { status: "in_progress" }, jobs: [], annotations: {} }).action).toBe("wait");
    expect(retryDecision({ run: { status: "completed", conclusion: "success" }, jobs: [], annotations: {} }).action).toBe("stop");
  });
  it("stay stopped after a real failure, a cancelled run or a newer commit", () => {
    const broken = { id: 3, name: "linux-x64", conclusion: "failure", runner_id: 9, steps: [{}] };
    expect(retryDecision({ run, jobs: [lost, broken], annotations })).toEqual({ action: "stop", reason: "Not only machines were missing: linux-x64." });
    expect(retryDecision({ run, jobs: [lost], annotations: { 1: ["The run was canceled by @someone."] } }).action).toBe("stop");
    expect(retryDecision({ run, jobs: [lost], annotations, newerRun: 12 }).action).toBe("stop");
  });
});
