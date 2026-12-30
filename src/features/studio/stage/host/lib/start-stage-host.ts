import { listenForStageJobs } from "./listen-for-stage-jobs";
import { createStageOpener } from "./open-stage";
import { stageClient } from "./stage-client";
import { createStageHost } from "./stage-host";

export function startStageHost() {
  void listenForStageJobs(createStageHost(stageClient, createStageOpener(async () => (await import("virtual:stage-runtime")).default)));
}
