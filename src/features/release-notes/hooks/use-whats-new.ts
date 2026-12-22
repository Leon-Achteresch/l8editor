import { useEffect, useState } from "react";
import { BUNDLED_RELEASES } from "../lib/bundled-releases";
import { releasesBetween } from "../lib/releases-between";
import { readSeenVersion, storeSeenVersion } from "../lib/seen-version";
import type { WhatsNew } from "../types/whats-new";

export function useWhatsNew(installed: string | undefined): WhatsNew {
  const [seen] = useState(readSeenVersion);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (installed) storeSeenVersion(installed);
  }, [installed]);
  const releases = installed && seen ? releasesBetween(BUNDLED_RELEASES, seen, installed) : [];
  return { releases, open: releases.length > 0 && !closed, close: () => setClosed(true) };
}
