import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { useStudioStore } from "../lib/studio-store";
import { threadHeading } from "./lib/thread-heading";

export function StudioThreadTitle() {
  const { project, parentId, parentTitle, title, version } = useStudioStore(useShallow(threadHeading));
  const openThread = useStudioStore((state) => state.openThread);
  return <nav className="studio-title" aria-label="Pfad">
    {project && <><span>{project}</span><i aria-hidden="true">/</i></>}
    {parentId !== null && <><Button variant="ghost" className="studio-title-parent" title="Zurück zum Chat" onClick={() => void openThread(parentId)}>{parentTitle}</Button><i aria-hidden="true">/</i></>}
    <h2>{title}</h2>
    {version !== null && <small>Version {version}</small>}
  </nav>;
}
