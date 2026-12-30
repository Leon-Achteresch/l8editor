import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { useStudioChat } from "../chat/hooks/use-studio-chat";
import { threadHeading } from "./lib/thread-heading";
import type { StudioThreadTitleProps } from "./types/studio-sidebar";

export function StudioThreadTitle({ withProject = true }: StudioThreadTitleProps) {
  const { project, parentId, parentTitle, title, version } = useStudioChat(useShallow(threadHeading));
  const openThread = useStudioChat((state) => state.openThread);
  return <nav className="studio-title" aria-label="Pfad">
    {withProject && project && <><span>{project}</span><i aria-hidden="true">/</i></>}
    {parentId !== null && <><Button variant="ghost" className="studio-title-parent" title={parentTitle ?? undefined} onClick={() => void openThread(parentId)}><span>{parentTitle}</span></Button><i aria-hidden="true">/</i></>}
    <h2>{title}</h2>
    {version !== null && <small>Version {version}</small>}
  </nav>;
}
