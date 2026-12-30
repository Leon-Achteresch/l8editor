import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deferred } from "@/lib/deferred";
import type { StageJob, StageReply, StageRequest } from "../../types/stage-messages";
import type { StageBackend, StageOutcome, StagePort } from "../types/stage-host";
import { previewSize } from "./drive-stage";
import { createStageHost } from "./stage-host";
import { HUNG, QUIET_TICK_MS, QUIET_TICKS } from "./stage-talk";

const awake = vi.hoisted(() => ({ now: 0 }));
vi.mock("./keep-awake", () => ({ keepAwake: () => { awake.now += 1; return () => { awake.now -= 1; }; } }));

const JOB: StageJob = { id: "a", kind: "render", code: "", width: 2, height: 2, fps: 4, duration: 1, transparent: false, samples: 4, indexes: null, media: [], fonts: [], camera: null };
const pixels = (width = 2, height = 2) => new ArrayBuffer(width * height * 4);
const flush = () => vi.advanceTimersByTimeAsync(0);

type Runtime = (request: StageRequest, reply: (message: StageReply) => void) => void;

function honest(frames: number, hasSound = false): Runtime {
  return (request, reply) => {
    if (request.type === "start") reply({ type: "ready", frames, hasSound });
    if (request.type === "frame") reply({ type: "frame", index: request.index, width: request.width ?? 2, height: request.height ?? 2, pixels: pixels(request.width, request.height) });
    if (request.type === "layout") reply({ type: "layout", index: request.index, objects: [] });
    if (request.type === "sound") reply({ type: "sound", samples: new Float32Array(4) });
  };
}

function setUp(runtime: Runtime, job: Partial<StageJob> = {}) {
  const events: string[] = [];
  const done = new Map<string, StageOutcome>();
  const open = { now: 0, most: 0, closed: 0 };
  const backend: StageBackend = {
    job: async (id) => ({ ...JOB, ...job, id }),
    frame: vi.fn(async (_, { index }) => { events.push(`sent ${index}`); return true; }),
    layout: async (_, index) => { events.push(`layout ${index}`); },
    sound: async () => { events.push("sound"); },
    done: async (id, outcome) => { events.push(`done ${id}`); done.set(id, outcome); },
  };
  const host = createStageHost(backend, async () => {
    open.now += 1;
    open.most = Math.max(open.most, open.now);
    const port: StagePort = {
      onmessage: null,
      postMessage: (request) => {
        if (request.type === "frame") events.push(`asked ${request.index}`);
        runtime(request, (data) => queueMicrotask(() => port.onmessage?.(new MessageEvent("message", { data }))));
      },
      close: () => undefined,
    };
    return { port, loaded: Promise.resolve(), close: () => { open.now -= 1; open.closed += 1; } };
  });
  return { host, backend, events, done, open };
}

beforeEach(() => { vi.useFakeTimers(); Object.assign(awake, { now: 0 }); });
afterEach(() => {
  vi.useRealTimers();
  expect(awake.now).toBe(0);
});

describe("stage host", () => {
  it("sends the frames in order and asks for exactly one ahead", async () => {
    const { host, backend, events, done, open } = setUp(honest(3));
    const held = deferred<boolean>();
    vi.mocked(backend.frame).mockImplementationOnce(async () => { events.push("sent 0"); return held.promise; });
    const finished = host.run("a");
    await flush();
    expect(events).toEqual(["asked 0", "asked 1", "sent 0"]);
    held.resolve(true);
    await finished;
    expect(events.filter((event) => event.startsWith("sent"))).toEqual(["sent 0", "sent 1", "sent 2"]);
    expect(done.get("a")).toEqual({ log: [] });
    expect(open).toMatchObject({ now: 0, closed: 1 });
  });

  it("asks for the layout every quarter second of a render and after each preview picture", async () => {
    const render = setUp(honest(6), { fps: 8 });
    await render.host.run("a");
    expect(render.events.filter((event) => event.startsWith("layout"))).toEqual(["layout 0", "layout 2", "layout 4"]);
    const preview = setUp(honest(30), { kind: "preview", indexes: [3, 17] });
    await preview.host.run("a");
    expect(preview.events).toEqual(["asked 3", "asked 17", "sent 3", "layout 3", "sent 17", "layout 17", "done a"]);
  });

  it("delivers only the sound when no frames are wanted", async () => {
    const { host, events } = setUp(honest(30, true), { indexes: [] });
    await host.run("a");
    expect(events).toEqual(["sound", "done a"]);
  });

  it("leaves the sound out of a preview", async () => {
    const { host, events } = setUp(honest(30, true), { kind: "preview", indexes: [0] });
    await host.run("a");
    expect(events).not.toContain("sound");
  });

  it("asks for smaller preview pictures and keeps their shape", () => {
    expect(previewSize({ kind: "preview", width: 1920, height: 1080 })).toEqual({ width: 960, height: 540 });
    expect(previewSize({ kind: "preview", width: 1080, height: 1920 })).toEqual({ width: 540, height: 960 });
    expect(previewSize({ kind: "preview", width: 640, height: 360 })).toBeNull();
    expect(previewSize({ kind: "render", width: 1920, height: 1080 })).toBeNull();
  });

  it("reports a failing scene with its line and its log", async () => {
    const { host, done, open } = setUp((request, reply) => {
      if (request.type !== "start") return;
      for (let line = 0; line < 30; line++) reply({ type: "log", line: `Zeile ${line}` });
      reply({ type: "failed", message: "titel ist nicht definiert", line: 7 });
    });
    await host.run("a");
    expect(done.get("a")).toMatchObject({ error: { message: "titel ist nicht definiert", line: 7 } });
    expect(done.get("a")?.log).toHaveLength(20);
    expect(open.now).toBe(0);
  });

  it("rejects a frame of the wrong size", async () => {
    const { host, done, backend } = setUp((request, reply) => {
      if (request.type === "frame") reply({ type: "frame", index: request.index, width: 2, height: 2, pixels: pixels(1, 1) });
      else honest(1)(request, reply);
    });
    await host.run("a");
    expect(backend.frame).not.toHaveBeenCalled();
    expect(done.get("a")?.error?.message).toContain("falschen Größe");
  });

  it("removes a hung scene, but not one that only works slowly", async () => {
    let answer: (() => void) | null = null;
    const { host, done, open } = setUp((request, reply) => {
      if (request.type === "frame" && request.index === 0) answer = () => honest(2)(request, reply);
      else if (request.type !== "frame") honest(2)(request, reply);
    });
    const finished = host.run("a");
    await vi.advanceTimersByTimeAsync(QUIET_TICK_MS * (QUIET_TICKS - 1));
    expect(open.now).toBe(1);
    (answer as (() => void) | null)?.();
    await vi.advanceTimersByTimeAsync(QUIET_TICK_MS * (QUIET_TICKS - 1));
    expect(open.now).toBe(1);
    await vi.advanceTimersByTimeAsync(QUIET_TICK_MS);
    await finished;
    expect(done.get("a")?.error?.message).toBe(HUNG);
    expect(open.now).toBe(0);
  });

  it("lets a hidden window take its time as long as frames still come", async () => {
    const pace = QUIET_TICK_MS * QUIET_TICKS - 1_000;
    let free = 0;
    const { host, done, events } = setUp((request, reply) => {
      if (request.type !== "frame") { honest(4)(request, reply); return; }
      free = Math.max(free, Date.now()) + pace;
      setTimeout(() => honest(4)(request, reply), free - Date.now());
    });
    const finished = host.run("a");
    await vi.advanceTimersByTimeAsync(pace * 8);
    await finished;
    expect(events.filter((event) => event.startsWith("sent"))).toHaveLength(4);
    expect(done.get("a")).toEqual({ log: [] });
  });

  it("removes the frame at once when a job is cancelled and says nothing more", async () => {
    const { host, backend, done, open } = setUp(honest(3));
    vi.mocked(backend.frame).mockImplementation(() => new Promise(() => undefined));
    const finished = host.run("a");
    await flush();
    expect(open.now).toBe(1);
    expect(awake.now).toBe(1);
    host.cancel("a");
    await finished;
    expect(open.now).toBe(0);
    expect(done.size).toBe(0);
  });

  it("stops without a report when the app wants no more frames", async () => {
    const { host, backend, done, open } = setUp(honest(3));
    vi.mocked(backend.frame).mockResolvedValue(false);
    await host.run("a");
    expect(backend.frame).toHaveBeenCalledTimes(1);
    expect(done.size).toBe(0);
    expect(open.now).toBe(0);
  });

  it("works on one job at a time and skips a cancelled one in the queue", async () => {
    const { host, events, open, done } = setUp(honest(1));
    const first = host.run("a");
    void host.run("b");
    const last = host.run("c");
    host.cancel("b");
    await Promise.all([first, last]);
    expect(open.most).toBe(1);
    expect(events.filter((event) => event.startsWith("done"))).toEqual(["done a", "done c"]);
    expect(done.has("b")).toBe(false);
  });

  it("reports a job it cannot read and goes on with the next one", async () => {
    const { host, backend, done } = setUp(honest(1));
    vi.spyOn(backend, "job").mockRejectedValueOnce(new Error("Auftrag unlesbar"));
    void host.run("a");
    await host.run("b");
    expect(done.get("a")?.error?.message).toBe("Auftrag unlesbar");
    expect(done.get("b")).toEqual({ log: [] });
  });
});
