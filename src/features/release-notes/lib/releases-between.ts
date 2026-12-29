import { compareVersions } from "./compare-versions";
import { releaseHistorySchema } from "./release-notes-schema";
import type { Release } from "../types/release-notes";

export function releasesBetween(history: readonly Release[], installed: string, target: string): Release[] {
  return history
    .filter(({ version }) => compareVersions(version, installed) > 0 && compareVersions(version, target) <= 0)
    .sort((left, right) => compareVersions(right.version, left.version));
}

export function announcedReleases(manifest: Record<string, unknown>, installed: string, offered: string): Release[] {
  const history = releaseHistorySchema.safeParse(manifest.releaseNotes);
  return history.success ? releasesBetween(history.data, installed, offered) : [];
}
