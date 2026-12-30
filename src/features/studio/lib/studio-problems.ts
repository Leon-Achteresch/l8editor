import { CANCELLED } from "@/features/ai-chat/lib/chat-notes";
import { CONTEXT_TOO_LONG } from "@/features/ai-chat/lib/context-limit";
import { errorMessage } from "@/lib/error-message";
import { fileName } from "@/lib/file-name";
import type { StudioProblem, StudioProblemKind } from "../types/studio-problem";

const LOGIN = /codex login|auth login|melde dich|nicht angemeldet|not logged in|api-key|unauthorized|\b401\b/i;
const LIMIT = /usage limit|rate limit|limit erreicht|kontingent|quota|\b429\b|zu viele anfragen/i;

const PROJECT_GONE = /^Die Projektdatei „.*“ ist nicht mehr da\./;
const REFUSALS = new Set(["studio-capacity", "studio-project-busy"]);

export function isRefusal(cause: unknown) {
  return REFUSALS.has(errorMessage(cause, ""));
}

export function isCancelled(cause: unknown) {
  return errorMessage(cause, "") === CANCELLED;
}

export class StudioFailure extends Error {
  readonly kind: StudioProblemKind;
  readonly files?: string[];

  constructor(kind: StudioProblemKind, cause: unknown, fallback: string, files?: string[]) {
    super(errorMessage(cause, fallback), { cause });
    this.name = "StudioFailure";
    this.kind = kind;
    this.files = files;
  }
}

export function backgroundFailure(cause: unknown, files: string[]) {
  const message = errorMessage(cause, "");
  const broken = files.filter((file) => message.includes(`„${fileName(file)}“`));
  if (broken.length) return new StudioFailure("import", null, message, broken);
  return PROJECT_GONE.test(message) ? new StudioFailure("missing", null, message) : cause;
}

export function answerProblem(cause: unknown): StudioProblem {
  if (cause instanceof StudioFailure) return { kind: cause.kind, message: cause.message, ...(cause.files && { files: cause.files }) };
  const message = errorMessage(cause, "Die Anfrage ist fehlgeschlagen.").split("\n")[0];
  if (message === CONTEXT_TOO_LONG) return { kind: "context", message };
  if (LIMIT.test(message)) return { kind: "limit", message };
  return { kind: LOGIN.test(message) ? "login" : "answer", message };
}
