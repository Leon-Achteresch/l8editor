import type { StageJob, StageReply, StageRequest } from "../../types/stage-messages";
import type { OpenScene, StageScene } from "../types/stage-scene";
import { describeProblem } from "../scene/lib/scene-problem";

export function serveStage(port: MessagePort, open: OpenScene): void {
  let job: StageJob | null = null;
  let scene: Promise<StageScene> | null = null;
  let failed = false;
  let queue: Promise<void> = Promise.resolve();
  let delivery: Promise<void> = Promise.resolve();

  const send = (reply: StageReply, transfer: Transferable[] = []) => port.postMessage(reply, transfer);

  const fail = (error: unknown) => {
    if (failed) return;
    failed = true;
    send({ type: "failed", ...describeProblem(error, job?.code) });
  };

  const answer = async (request: StageRequest) => {
    if (request.type === "start") {
      job = request.job;
      failed = false;
      scene = open(request.job, (line) => send({ type: "log", line }));
      const { frames, hasSound } = await scene;
      return send({ type: "ready", frames, hasSound });
    }
    if (!job || !scene) throw new Error("Die Szene ist noch nicht gestartet.");
    const running = await scene;
    if (request.type === "layout") {
      return send({ type: "layout", index: request.index, objects: await running.layout(request.index) });
    }
    if (request.type === "sound") {
      const samples = await running.sound();
      return send({ type: "sound", samples }, samples ? [samples.buffer] : []);
    }
    const width = request.width ?? job.width;
    const height = request.height ?? job.height;
    const read = await running.frame(request.index, width, height);
    const before = delivery;
    delivery = Promise.all([read(), before]).then(([pixels]) => send({ type: "frame", index: request.index, width, height, pixels }, [pixels])).catch(fail);
    await before;
    return undefined;
  };

  port.onmessage = ({ data }: MessageEvent<StageRequest>) => {
    queue = queue.then(() => (failed && data.type !== "start" ? undefined : answer(data))).catch(fail);
  };
}
