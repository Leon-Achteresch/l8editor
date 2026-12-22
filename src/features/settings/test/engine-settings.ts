import type { EngineSettings } from "../types/engine-settings";

export const TEST_ENGINE_SETTINGS: EngineSettings = {
  general: { undoLevels: 32, createLayersAtCompStart: true },
  startup: { offerCrashRecovery: true },
  project: { compactProjectFiles: false },
  autoSave: { enabled: true, intervalMinutes: 20, maxVersions: 5, location: "nextToProject", folder: "", saveOnRenderStart: true },
  import: { stillFootage: "compLength", stillSeconds: 5 },
  export: { defaultOutputFolder: "" },
  disk: { diskCacheEnabled: true, diskCacheMaxGb: 20, diskCacheFolder: "" },
  memory: { ramReservedGb: 6, layerCacheMb: 1024, mediaCacheMb: 1024, reduceCacheWhenLow: true },
  preview: { spacebar: { moveTimeToPreviewTime: false, resolution: "auto", skip: 0, preRoll: 0, postRoll: 0 } },
};
