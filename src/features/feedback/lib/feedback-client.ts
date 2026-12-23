import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { FeedbackFacts, OpenIssue } from "../types/feedback-facts";
import type { FeedbackKind, IssueText } from "../types/feedback-draft";

export const factsSchema = z.object({
  version: z.string(),
  system: z.string(),
  webview: z.string().nullable(),
  userName: z.string().nullable(),
  crash: z.string().nullable(),
  projectChecked: z.boolean(),
  project: z.object({ width: z.number(), height: z.number(), frameRate: z.number(), seconds: z.number(), layers: z.number(), comps: z.number() }).nullable(),
  privateWords: z.array(z.string()),
});

export const openIssueSchema = z.object({ number: z.number(), title: z.string(), url: z.string(), body: z.string() });

export async function readFacts(): Promise<FeedbackFacts | null> {
  if (!isTauri()) return null;
  return factsSchema.parse(await invoke<unknown>("feedback_facts"));
}

export async function loadOpenIssues(): Promise<OpenIssue[]> {
  return z.array(openIssueSchema).parse(await invoke<unknown>("feedback_open_issues"));
}

export async function isCliReady(): Promise<boolean> {
  return z.boolean().parse(await invoke<unknown>("feedback_cli_ready"));
}

const deliverySchema = z.object({ url: z.string().nullable(), foundEarlier: z.boolean() });

export async function sendIssue(issue: { id: string; kind: FeedbackKind; text: IssueText; earlier: IssueText | null }) {
  return deliverySchema.parse(await invoke<unknown>("feedback_send", issue));
}

export async function saveReport(text: string, image: string | null): Promise<boolean> {
  return z.boolean().parse(await invoke<unknown>("feedback_save", { text, image }));
}
