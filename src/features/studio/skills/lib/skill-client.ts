import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { StudioFoundOnline, StudioLookedSkill, StudioSkill, StudioSkillPreview } from "../types/studio-skill";

const skillSchema = z.object({
  name: z.string(), description: z.string(), files: z.number(), url: z.string(), commit: z.string().nullable(), license: z.string().nullable(), installed: z.number(), enabled: z.boolean(),
});
const previewSchema = z.object({
  id: z.string(), name: z.string(), description: z.string(), url: z.string(), commit: z.string().nullable(), license: z.string().nullable(),
  files: z.array(z.object({ path: z.string(), text: z.string() })), skipped: z.array(z.string()).default([]), installed: z.boolean(),
  changes: z.array(z.object({ path: z.string(), kind: z.enum(["new", "changed", "removed"]), before: z.string().nullable(), after: z.string().nullable() })).default([]),
});
const lookedSchema = z.object({ skill: previewSchema.nullable(), choices: z.array(z.object({ name: z.string(), description: z.string().nullable().default(null), folder: z.string().default(""), source: z.string() })).default([]), more: z.number().default(0) });
const foundSchema = z.object({
  repositories: z.array(z.object({ repository: z.string(), description: z.string(), stars: z.number(), license: z.string().nullable(), updated: z.string(), url: z.string() })),
  message: z.string().nullable(),
});

export async function loadStudioSkills(): Promise<StudioSkill[]> {
  return z.array(skillSchema).parse(await invoke<unknown>("studio_skills"));
}

export async function findStudioSkills(words: string): Promise<StudioFoundOnline> {
  return { words, ...foundSchema.parse(await invoke<unknown>("studio_skill_find", { text: words })) };
}

export async function previewStudioSkill(source: string): Promise<StudioLookedSkill> {
  return lookedSchema.parse(await invoke<unknown>("studio_skill_preview", { source }));
}

export async function updateStudioSkill(name: string): Promise<StudioSkillPreview> {
  return previewSchema.parse(await invoke<unknown>("studio_skill_update", { name }));
}

export async function addStudioSkill(preview: string): Promise<StudioSkill> {
  return skillSchema.parse(await invoke<unknown>("studio_skill_add", { preview }));
}

export async function removeStudioSkill(name: string): Promise<void> {
  await invoke("studio_skill_remove", { name });
}

export async function enableStudioSkill(name: string, enabled: boolean): Promise<StudioSkill> {
  return skillSchema.parse(await invoke<unknown>("studio_skill_enable", { name, enabled }));
}
