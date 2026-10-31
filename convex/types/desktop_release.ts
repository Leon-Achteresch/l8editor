import type { z } from "zod";
import type { githubReleaseSchema, updateManifestSchema, updateRequestSchema } from "../lib/desktop_release";

export type GithubRelease = z.infer<typeof githubReleaseSchema>;
export type UpdateManifest = z.infer<typeof updateManifestSchema>;
export type UpdateRequest = z.infer<typeof updateRequestSchema>;
