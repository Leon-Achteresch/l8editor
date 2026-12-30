import { useEffect, useState } from "react";
import { searchStudioThreads } from "../../lib/studio-client";
import type { StudioFound } from "../../types/studio-found";

const PAUSE_MS = 220;
const SHORTEST = 2;
const NOTHING: { text: string; found: StudioFound[]; failed: boolean } = { text: "", found: [], failed: false };

export function useFoundMessages(query: string) {
  const text = query.trim();
  const [result, setResult] = useState(NOTHING);
  useEffect(() => {
    if (text.length < SHORTEST) return;
    let wanted = true;
    const timer = setTimeout(() => {
      searchStudioThreads(text).then(
        (found) => { if (wanted) setResult({ text, found, failed: false }); },
        (cause: unknown) => { console.error("Die Nachrichten konnten nicht durchsucht werden.", cause); if (wanted) setResult({ text, found: [], failed: true }); },
      );
    }, PAUSE_MS);
    return () => { wanted = false; clearTimeout(timer); };
  }, [text]);
  const searching = text.length >= SHORTEST && result.text !== text;
  return { found: text.length < SHORTEST || searching ? NOTHING.found : result.found, searching, failed: !searching && text.length >= SHORTEST && result.failed };
}
