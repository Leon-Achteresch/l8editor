import { useEffect, useRef, useState } from "react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { useProjectStore } from "@/stores/project-store";
import { currentStudioVersion } from "../../lib/studio-client";
import { samePath } from "../../lib/studio-lists";
import { useStudioStore } from "../../lib/studio-store";
import type { StudioThread } from "../../types/studio-thread";
import type { CheckedVersion, VersionStanding } from "../types/version-standing";

const EDIT_PAUSE_MS = 500;
const UNKNOWN: VersionStanding = { current: null, changed: null };

export function useCurrentVersion(thread: StudioThread | null, expected: string | null): VersionStanding {
  const visible = useEditorVisible();
  const open = useProjectStore((state) => thread !== null && thread.project !== null && samePath(state.path, thread.project));
  const revision = useProjectStore((state) => state.revision);
  const busy = useStudioStore((state) => state.run !== null);
  const [checked, setChecked] = useState<CheckedVersion | null>(null);
  const asked = useRef<string | null>(null);
  const id = thread?.id ?? null;
  const key = `${id}:${expected}:${thread?.versions.length ?? 0}`;

  useEffect(() => {
    if (id === null || expected === null || !open || !visible || busy) return;
    let wanted = true;
    const show = (found: CheckedVersion) => { if (wanted) setChecked(found); };
    const timer = setTimeout(() => {
      asked.current = key;
      currentStudioVersion(id).then((version) => show({ key, known: true, version }), () => show({ key, known: false, version: null }));
    }, asked.current === key ? EDIT_PAUSE_MS : 0);
    return () => { wanted = false; clearTimeout(timer); };
  }, [id, expected, key, open, visible, busy, revision]);

  if (!open) return UNKNOWN;
  if (checked?.key !== key) return { current: expected, changed: null };
  if (!checked.known) return UNKNOWN;
  return { current: checked.version, changed: checked.version === null ? expected : null };
}
