import { useEffect, useState } from "react";
import { useProjectStore } from "@/stores/project-store";
import { readComposition, readMedia, readOpenProject } from "../../lib/studio-engine";
import { samePath } from "../../lib/studio-lists";
import type { StudioLayerMention, StudioMedia } from "../../types/studio-context";
import type { ProjectMentions } from "../types/project-mentions";

const MENTIONED = new Set(["Video", "Image", "Image Sequence", "Audio", "3D Model"]);
const NONE: ProjectMentions = { media: [], layers: [] };

async function readMentions(): Promise<ProjectMentions> {
  const { items, activeComp } = await readOpenProject();
  const media: StudioMedia[] = await Promise.all(items.filter((item) => MENTIONED.has(item.type)).map(readMedia));
  if (!activeComp) return { media, layers: [] };
  const { layers } = await readComposition(activeComp);
  return { media, layers: layers.map(({ id, name }): StudioLayerMention => ({ comp: activeComp, layer: id, name })) };
}

export function useProjectMentions(wanted: boolean, project: string | null) {
  const [mentions, setMentions] = useState<ProjectMentions>(NONE);
  const open = useProjectStore((state) => project !== null && samePath(state.path, project));
  useEffect(() => {
    if (!wanted) return;
    if (!open) { setMentions(NONE); return; }
    let active = true;
    readMentions().then(
      (found) => { if (active) setMentions(found); },
      (cause: unknown) => { console.error("Medien und Ebenen konnten nicht gelesen werden.", cause); if (active) setMentions(NONE); },
    );
    return () => { active = false; };
  }, [wanted, open]);
  return mentions;
}
