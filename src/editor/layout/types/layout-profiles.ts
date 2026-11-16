import type { z } from "zod";
import type { RefObject } from "react";
import type { GroupImperativeHandle } from "react-resizable-panels";
import type { layoutProfileSizesSchema, layoutProfilesSchema } from "../lib/layout-profiles";

export type LayoutProfileSizes = z.infer<typeof layoutProfileSizesSchema>;
export type LayoutProfile = z.infer<typeof layoutProfilesSchema>["profiles"][number];
export type LayoutProfileGroups = Record<keyof LayoutProfileSizes, RefObject<GroupImperativeHandle | null>>;

export interface StoredLayoutProfiles {
  profiles: LayoutProfile[];
  problem: string | null;
}

export interface LayoutProfilesController extends StoredLayoutProfiles {
  groups: LayoutProfileGroups;
  available: boolean;
  error: string | null;
  saveProfile: (name: string) => boolean;
  applyProfile: (name: string) => boolean;
  deleteProfile: (name: string) => boolean;
  resetProfiles: () => boolean;
}

export interface LayoutProfilesPopoverProps {
  controller: LayoutProfilesController;
}
