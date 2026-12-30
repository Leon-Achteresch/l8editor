import { openScene } from "./lib/open-scene";
import { serveStage } from "./lib/serve-stage";

window.addEventListener("message", ({ data, ports }: MessageEvent<{ type?: string } | null>) => {
  if (data?.type === "port" && ports[0]) serveStage(ports[0], openScene);
});
