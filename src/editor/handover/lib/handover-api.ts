import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { commitEditorDrafts } from "../../lib/editor-draft-commit";
import type { AcceptHandoverOptions, HandoverStep, PackHandoverOptions } from "../types/handover";
import {
  acceptedPathSchema, handedNoteSchema, handoverOverviewSchema, handoverPackageSchema, handoverStepSchema, packedBytesSchema,
} from "./handover-schema";

async function invokeWithSteps(command: string, parameters: Record<string, unknown>, onStep: (step: HandoverStep) => void) {
  let running = true;
  const onProgress = new Channel<unknown>((value) => {
    const step = handoverStepSchema.safeParse(value);
    if (running && step.success) onStep(step.data);
  });
  try { return await invoke<unknown>(command, { ...parameters, onProgress }); }
  finally { running = false; }
}

export async function readHandoverOverview(usedOnly: boolean) {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  if (!await commitEditorDrafts()) throw new Error("Die offene Eingabe konnte nicht übernommen werden.");
  return handoverOverviewSchema.parse(await invoke<unknown>("handover_overview", { usedOnly }));
}

export async function packHandover({ path, usedOnly, note, onStep }: PackHandoverOptions) {
  return packedBytesSchema.parse(await invokeWithSteps("handover_pack", { path, usedOnly, note }, onStep));
}

export async function describeHandover(path: string) {
  return handoverPackageSchema.parse(await invoke<unknown>("handover_describe", { path }));
}

export async function acceptHandover({ path, folder, onStep }: AcceptHandoverOptions) {
  return acceptedPathSchema.parse(await invokeWithSteps("handover_accept", { path, folder }, onStep));
}

export async function cancelHandover() {
  await invoke("handover_cancel");
}

export async function readHandedNote(project: string) {
  return isTauri() ? handedNoteSchema.parse(await invoke<unknown>("handover_note", { project })) : null;
}
