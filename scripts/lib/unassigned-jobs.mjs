const NEVER_ASSIGNED = /was not acquired by Runner/i;
const UNFINISHED = ["failure", "cancelled", "timed_out", "startup_failure"];

export function retryDecision({ run, jobs, annotations, newerRun, maxAttempts }) {
  if (run.status !== "completed") return { action: "wait" };
  if (run.conclusion === "success") return { action: "stop", reason: "The run succeeded." };
  if (newerRun) return { action: "stop", reason: `Run ${newerRun} of a later commit covers these changes.` };
  const unfinished = jobs.filter((job) => UNFINISHED.includes(job.conclusion));
  const unassigned = unfinished.filter((job) => job.runner_id === 0 && job.steps.length === 0
    && (annotations[job.id] ?? []).some((message) => NEVER_ASSIGNED.test(message)));
  if (!unassigned.length) return { action: "stop", reason: "Every job got a machine. A real failure needs a look." };
  const failed = unfinished.filter((job) => !unassigned.includes(job));
  if (failed.length) return { action: "stop", reason: `Not only machines were missing: ${failed.map(({ name }) => name).join(", ")}.` };
  if (run.run_attempt >= maxAttempts) return { action: "stop", reason: `Still no machine after ${run.run_attempt} attempts.` };
  return { action: "retry", jobs: unassigned.map(({ name }) => name) };
}
