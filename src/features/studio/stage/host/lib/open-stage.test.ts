import { afterEach, expect, it, vi } from "vitest";
import type { StageJob } from "../../types/stage-messages";
import { createStageOpener } from "./open-stage";

vi.mock("@tauri-apps/api/core", () => ({ convertFileSrc: (path: string, protocol: string) => `http://${protocol}.localhost/${path}` }));

const JOB = { width: 1920, height: 1080 } as StageJob;

afterEach(() => { document.body.replaceChildren(); });

it("keeps the scene sealed, out of sight and out of reach of the keyboard", async () => {
  const stage = await createStageOpener(async () => "runtime")(JOB);
  const frame = document.querySelector("iframe");
  expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
  expect(frame?.getAttribute("src")).toBe("http://l8scene.localhost/");
  expect(frame?.getAttribute("aria-hidden")).toBe("true");
  expect(frame?.tabIndex).toBe(-1);
  expect(frame?.inert).toBe(true);
  expect(frame?.style.right).toBe("100%");
  expect(frame?.style.display).not.toBe("none");
  expect(document.activeElement).toBe(document.body);
  stage.close();
  expect(document.querySelector("iframe")).toBeNull();
});

it("hands over the runtime and one port once the page is there", async () => {
  const stage = await createStageOpener(async () => "runtime")(JOB);
  const frame = document.querySelector("iframe");
  const post = vi.fn();
  Object.defineProperty(frame, "contentWindow", { value: { postMessage: post } });
  frame?.dispatchEvent(new Event("load"));
  await stage.loaded;
  frame?.dispatchEvent(new Event("load"));
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith({ type: "boot", runtime: "runtime" }, "*", [expect.any(MessagePort)]);
});
