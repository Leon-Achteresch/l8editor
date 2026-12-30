import { GitBranchPlus, History, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { versionName } from "../lib/studio-messages";
import { useStudioStore } from "../lib/studio-store";
import { versionAnchor } from "../preview/lib/show-version";
import type { StudioVersionCardProps } from "./types/studio-chat-props";

export function StudioVersionCard({ version, current, note, locked }: StudioVersionCardProps) {
  const restore = useStudioStore((state) => state.restoreVersion);
  const fork = useStudioStore((state) => state.forkVersion);
  const off = current || locked;
  return <section id={versionAnchor(version.id)} tabIndex={-1} className="studio-version" aria-label={versionName(version.number)} data-current={current || undefined}>
    {version.image ? <img src={version.image} alt="" /> : <span className="studio-version-blank"><History size={14} aria-hidden="true" /></span>}
    <strong>{versionName(version.number)}{note && <small>{note}</small>}</strong>
    <div>
      <Button variant="ghost" size="sm" aria-disabled={off || undefined} onClick={() => { if (!off) void restore(version.id); }}>{current ? "Aktueller Stand" : <><RotateCcw aria-hidden="true" />Zurückholen</>}</Button>
      <Button variant="ghost" size="sm" onClick={() => void fork(version.id)}><GitBranchPlus aria-hidden="true" />Als Variante</Button>
    </div>
  </section>;
}
