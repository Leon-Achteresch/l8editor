import type { z } from "zod";
import type { storageInfoSchema } from "../lib/storage-info";
import type { EngineSettings, EngineSettingValues } from "./engine-settings";

export type StorageInfo = z.infer<typeof storageInfoSchema>;

export interface DiskCacheSettingsProps {
  settings: EngineSettings;
  change: (values: EngineSettingValues) => void;
  disk?: StorageInfo["disk"];
  clearing: boolean;
  onClear: () => void;
}
