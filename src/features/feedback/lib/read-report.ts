import { recentErrors } from "@/features/errors/lib/error-log";
import { redactSecrets } from "@/lib/redact-secrets";
import { readFacts } from "./feedback-client";
import { createRedactor } from "./redact";
import { reportContext } from "./report-context";
import { reportParts } from "./report-parts";
import type { ReportRequest } from "../types/report-request";

export async function readReport(request: ReportRequest, words: string) {
  const facts = await readFacts().catch((reason: unknown) => {
    console.error("Die technischen Angaben ließen sich nicht lesen.", reason);
    return null;
  });
  const redact = createRedactor(facts ?? { userName: null, privateWords: [] });
  return { context: reportContext(reportParts(facts, request.error, recentErrors(), redact)), words: redactSecrets(words) };
}
