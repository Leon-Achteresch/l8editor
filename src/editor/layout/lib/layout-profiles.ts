import { z } from "zod";

export const LAYOUT_PROFILE_LIMIT = 20;
export const LAYOUT_PROFILE_NAME_LIMIT = 48;
const percentage = z.number().finite().min(0).max(100);
const totalsOneHundred = (layout: Record<string, number>) => Math.abs(Object.values(layout).reduce((sum, size) => sum + size, 0) - 100) < 0.01;

export const layoutProfileSizesSchema = z.object({
  columns: z.object({ "editor-layout-main": percentage, "editor-layout-inspector": percentage }).strict().refine(totalsOneHundred),
  rows: z.object({ "editor-layout-stage": percentage, "editor-layout-timeline": percentage }).strict().refine(totalsOneHundred),
  stage: z.object({ "editor-layout-project": percentage, "editor-layout-viewer": percentage }).strict().refine(totalsOneHundred),
}).strict();

export const layoutProfileNameSchema = z.string().trim().min(1).max(LAYOUT_PROFILE_NAME_LIMIT);
export const layoutProfilesSchema = z.object({
  version: z.literal(1),
  profiles: z.array(z.object({ name: layoutProfileNameSchema, sizes: layoutProfileSizesSchema }).strict()).max(LAYOUT_PROFILE_LIMIT),
}).strict().refine(({ profiles }) => new Set(profiles.map((profile) => profile.name.toLowerCase())).size === profiles.length);

export const LAYOUT_GROUP_IDS = {
  columns: "l8-editor-layout-columns", rows: "l8-editor-layout-rows", stage: "l8-editor-layout-stage",
} as const;
