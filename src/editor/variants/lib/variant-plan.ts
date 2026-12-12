import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import type { VariantRequest } from "../types/variants";

export const variantIssueSchema = z.object({ code: z.string(), column: z.string().optional() });

export const variantPlanSchema = z.object({
  columns: z.array(z.object({ name: z.string(), status: z.string() })),
  problems: z.array(variantIssueSchema),
  rows: z.array(z.object({
    id: z.string(),
    name: z.string(),
    output: z.string(),
    errors: z.array(variantIssueSchema),
    warnings: z.array(variantIssueSchema),
  })),
  maxRows: z.number().int().positive(),
});

const queuedSchema = z.object({ queued: z.number().int().nonnegative() });

export async function planVariants(request: VariantRequest) {
  return variantPlanSchema.parse(await engineCall("variants.plan", { ...request }));
}

export async function queueVariants(request: VariantRequest) {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  return queuedSchema.parse(await invoke<unknown>("variants_queue", { params: request }));
}
