import { openScene } from "./lib/open-scene";
import { serveStage } from "./lib/serve-stage";

const STACK_LINES = 60;

Error.stackTraceLimit = STACK_LINES;

window.addEventListener("message", ({ data, ports }: MessageEvent<{ type?: string } | null>) => {
  if (data?.type === "port" && ports[0]) serveStage(ports[0], openScene);
});
