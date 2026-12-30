import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { StudioFoundSkill, StudioSkill, StudioSkillPreview } from "../types/studio-skill";

const skillSchema = z.object({
  name: z.string(), description: z.string(), enabled: z.boolean(), files: z.array(z.string()).default([]),
  source: z.object({ url: z.string(), commit: z.string().nullable(), license: z.string().nullable(), installed: z.number() }),
});
const previewSchema = z.object({
  id: z.string(), name: z.string(), description: z.string(), url: z.string(), commit: z.string().nullable(), license: z.string().nullable(),
  files: z.array(z.object({ path: z.string(), bytes: z.number(), text: z.string(), before: z.string().nullable().default(null) })),
});
const foundSchema = z.array(z.object({ name: z.string(), description: z.string(), source: z.string() }));

export async function loadStudioSkills(): Promise<StudioSkill[]> {
  return z.array(skillSchema).parse(await invoke<unknown>("studio_skills"));
}

export async function searchStudioSkills(text: string): Promise<StudioFoundSkill[]> {
  return foundSchema.parse(await invoke<unknown>("studio_skill_search", { text }));
}

export async function previewStudioSkill(source: string): Promise<StudioSkillPreview> {
  return previewSchema.parse(await invoke<unknown>("studio_skill_preview", { source }));
}

export async function addStudioSkill(preview: string): Promise<StudioSkill> {
  return skillSchema.parse(await invoke<unknown>("studio_skill_add", { preview }));
}

export async function updateStudioSkill(name: string): Promise<StudioSkillPreview | null> {
  return previewSchema.nullable().parse(await invoke<unknown>("studio_skill_update", { name }));
}

export async function removeStudioSkill(name: string): Promise<void> {
  await invoke("studio_skill_remove", { name });
}

export async function enableStudioSkill(name: string, enabled: boolean): Promise<StudioSkill> {
  return skillSchema.parse(await invoke<unknown>("studio_skill_enable", { name, enabled }));
}
