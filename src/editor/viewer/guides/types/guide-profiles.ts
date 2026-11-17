import type { z } from "zod";
import type { guideProfileSchema } from "../lib/guide-profiles";
import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { guideLineSchema } from "../lib/guide-lines";

export type GuideProfile = z.infer<typeof guideProfileSchema>;
export interface StoredGuideProfiles { profiles: GuideProfile[]; problem: string | null }
export interface GuideTarget { id: number; name: string; width: number; height: number }
export interface GuideProfilesProps { target: GuideTarget; generation: number; revision: number; busy: boolean; execute: ExecuteCommand }
export interface GuideProfileApplyProps { count: number; disabled: boolean; onApply: () => void }
export interface GuideLinesProps { guides: z.infer<typeof guideLineSchema>[]; width: number; height: number }
