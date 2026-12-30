import { z } from "zod";

const text = z.string().trim().min(1);

export const tasksSchema = z.object({ tasks: z.array(z.object({ title: text, state: z.enum(["open", "active", "done"]).catch("open") })).min(1) });
export const questionsSchema = z.object({ questions: z.array(z.object({ question: text, options: z.array(text).default([]), multiple: z.boolean().default(false) })).min(1) });
export const exportSchema = z.object({ path: text, width: z.number().nullish(), height: z.number().nullish(), seconds: z.number().nullish(), bytes: z.number().nullish() });
export const savedStyleSchema = z.object({ name: text });

export function parsedResult(content: string): unknown {
  try { return JSON.parse(content); } catch { return null; }
}
