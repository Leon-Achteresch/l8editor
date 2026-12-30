import { deferred } from "@/lib/deferred";
import type { Deferred } from "@/types/deferred";
import type { StageAnswer, StageFrameReply, StagePort, StageReady, StageTalk } from "../types/stage-host";
import { StageFailure } from "./stage-failure";
import { stageReplySchema } from "./stage-schemas";
import { StageStopped } from "./stage-stopped";

export const QUIET_TICK_MS = 30_000;
export const QUIET_TICKS = 3;
export const HUNG = "Die Szene hat sich 90 Sekunden lang nicht gemeldet. Mach sie einfacher: weniger Objekte, Teilchen oder Schleifen.";
const UNREADABLE = "Die Szene hat eine unlesbare Antwort geschickt.";
const LOG_LINES = 20;

function answerKey(type: StageAnswer["type"], index?: number) {
  return index === undefined ? type : `${type}:${index}`;
}

export function talkToStage(port: StagePort, signal: AbortSignal, log: string[]): StageTalk {
  const broken = deferred<never>();
  broken.promise.catch(() => undefined);
  const answers = new Map<string, Deferred<StageAnswer>>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let quiet = 0;

  const stop = () => broken.reject(new StageStopped());
  if (signal.aborted) stop();
  signal.addEventListener("abort", stop, { once: true });

  function answer(key: string) {
    const known = answers.get(key) ?? deferred<StageAnswer>();
    answers.set(key, known);
    return known;
  }

  port.onmessage = ({ data }) => {
    const parsed = stageReplySchema.safeParse(data);
    if (!parsed.success) { broken.reject(new StageFailure(UNREADABLE)); return; }
    const reply = parsed.data;
    if (reply.type === "log") { if (log.length < LOG_LINES) log.push(reply.line); return; }
    quiet = 0;
    if (reply.type === "failed") broken.reject(new StageFailure(reply.message, reply.line));
    else answer(answerKey(reply.type, "index" in reply ? reply.index : undefined)).resolve(reply);
  };

  function countQuiet() {
    quiet += 1;
    if (quiet === QUIET_TICKS) broken.reject(new StageFailure(HUNG));
  }

  function guard<T>(work: Promise<T>): Promise<T> {
    return Promise.race([work, broken.promise]);
  }

  async function within<T>(work: Promise<T>): Promise<T> {
    quiet = 0;
    timer = setInterval(countQuiet, QUIET_TICK_MS);
    try { return await guard(work); }
    finally { clearInterval(timer); }
  }

  async function receive<T extends StageAnswer["type"]>(type: T, index?: number) {
    const key = answerKey(type, index);
    const reply = await within(answer(key).promise);
    answers.delete(key);
    return reply as Extract<StageAnswer, { type: T }>;
  }

  return {
    start: (job): Promise<StageReady> => { port.postMessage({ type: "start", job }); return receive("ready"); },
    requestFrame: (index, size) => port.postMessage({ type: "frame", index, ...size }),
    requestLayout: (index) => port.postMessage({ type: "layout", index }),
    frame: (index): Promise<StageFrameReply> => receive("frame", index),
    layout: async (index) => (await receive("layout", index)).objects,
    sound: async () => { port.postMessage({ type: "sound" }); return (await receive("sound")).samples; },
    guard,
    within,
    close: () => {
      clearInterval(timer);
      signal.removeEventListener("abort", stop);
      port.onmessage = null;
      port.close();
    },
  };
}
