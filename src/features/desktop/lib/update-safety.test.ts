import { expect, it, vi } from "vitest";
import { engineCall } from "@/editor/lib/engine";
import { installWithSessionEnded } from "./update-safety";

vi.mock("@/editor/lib/engine", async (original) => ({ ...await original<typeof import("@/editor/lib/engine")>(), engineCall: vi.fn() }));

it.each([false, true])("ends the session before the installer may end the app and goes on when the app stays (failing: %s)", async (fails) => {
  const steps: unknown[] = [];
  vi.mocked(engineCall).mockImplementation(async (command, params) => { steps.push([command, params]); });
  const install = async () => { steps.push("install"); if (fails) throw new Error("refused"); };
  const installed = installWithSessionEnded({ install });
  await (fails ? expect(installed).rejects.toThrow("refused") : installed);
  expect(steps).toEqual([["l8.endSession", { ended: true }], "install", ["l8.endSession", { ended: false }]]);
});
