import { setTimeout as sleep } from "node:timers/promises";
import { githubApi } from "./lib/github-api.mjs";
import { retryDecision } from "./lib/unassigned-jobs.mjs";

const MAX_ATTEMPTS = 9;
const RETRY_PAUSE_MS = 5 * 60 * 1000;
const POLL_MS = 60 * 1000;
const run = process.env.RUN_ID;
if (!/^\d+$/.test(run ?? "")) throw new Error("RUN_ID is required.");
const api = githubApi({ repository: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN });

async function readState() {
  const current = await api(`actions/runs/${run}`);
  if (current.status !== "completed" || current.conclusion === "success") return { run: current, jobs: [], annotations: {}, maxAttempts: MAX_ATTEMPTS };
  const { jobs } = await api(`actions/runs/${run}/jobs?per_page=100`);
  const annotations = {};
  for (const job of jobs.filter((candidate) => candidate.conclusion !== "success" && candidate.runner_id === 0 && !candidate.steps.length)) {
    annotations[job.id] = ((await api(`check-runs/${job.id}/annotations`)) ?? []).map(({ message }) => message);
  }
  const { workflow_runs: runs } = await api(`actions/workflows/${current.workflow_id}/runs?branch=${encodeURIComponent(current.head_branch)}&per_page=10`);
  const newerRun = runs.find((candidate) => candidate.run_number > current.run_number && !["cancelled", "failure"].includes(candidate.conclusion))?.id;
  return { run: current, jobs, annotations, newerRun, maxAttempts: MAX_ATTEMPTS };
}

for (;;) {
  const decision = retryDecision(await readState());
  if (decision.action === "wait") {
    await sleep(POLL_MS);
    continue;
  }
  if (decision.action === "stop") {
    console.log(decision.reason);
    break;
  }
  await sleep(RETRY_PAUSE_MS);
  if (retryDecision(await readState()).action !== "retry") continue;
  console.log(`Running again: ${decision.jobs.join(", ")}.`);
  await api(`actions/runs/${run}/rerun-failed-jobs`, { method: "POST" });
  await sleep(POLL_MS);
}
