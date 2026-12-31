import { useEffect, useState } from "react";
import { compareVersions } from "../lib/compare-versions";
import { releasesBetween } from "../lib/releases-between";
import { readSeenVersion, storeSeenVersion } from "../lib/seen-version";
import type { Release } from "../types/release-notes";
import type { WhatsNew } from "../types/whats-new";

export function useWhatsNew(installed: string | undefined): WhatsNew {
  const [seen] = useState(readSeenVersion);
  const [releases, setReleases] = useState<Release[]>([]);
  useEffect(() => {
    if (installed) storeSeenVersion(installed);
  }, [installed]);
  useEffect(() => {
    if (!installed || !seen || compareVersions(installed, seen) <= 0) return;
    let shown = true;
    import("../lib/bundled-releases").then(
      ({ BUNDLED_RELEASES }) => { if (shown) setReleases(releasesBetween(BUNDLED_RELEASES, seen, installed)); },
      (cause: unknown) => console.error("Die Neuerungen konnten nicht geladen werden.", cause),
    );
    return () => { shown = false; };
  }, [installed, seen]);
  const [closed, setClosed] = useState(false);
  return { releases, open: releases.length > 0 && !closed, close: () => setClosed(true) };
}
