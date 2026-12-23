import type { z } from "zod";
import type { factsSchema, openIssueSchema } from "../lib/feedback-client";

export type FeedbackFacts = z.infer<typeof factsSchema>;
export type OpenIssue = z.infer<typeof openIssueSchema>;
