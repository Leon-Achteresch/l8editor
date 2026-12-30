import { useEffect, useState } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { useStudioProvider } from "../hooks/use-studio-provider";
import { useStudioStore } from "../lib/studio-store";
import { useStudioStyles } from "../lib/studio-styles-store";
import { StudioSkillManager } from "../skills/StudioSkillManager";
import { useStudioColumns } from "../shell/hooks/use-studio-columns";
import { useFileDrop } from "./hooks/use-file-drop";
import { focusComposer } from "./lib/focus-composer";
import { StudioChatPane } from "./StudioChatPane";
import { StudioConversation } from "./StudioConversation";
import { StudioStyleManager } from "./StudioStyleManager";
import "./studio-panes.css";

const PANE_WIDTH = { defaultSize: "50%", minSize: 320 } as const;

export function StudioChats() {
  const visible = useEditorVisible();
  const provider = useStudioProvider();
  const [managing, setManaging] = useState(false);
  const besideSide = useStudioStore((state) => state.beside?.side ?? null);
  const { setWatching, changeDraft } = useStudioStore.getState();
  const loadStyles = useStudioStyles((state) => state.load);
  const split = besideSide !== null;
  const sides = split ? ["left", "right"] as const : ["left"] as const;
  const columns = useStudioColumns(sides.map((side) => `studio-chat-${side}`), "l8-studio-chat-columns");
  useEffect(() => { void loadStyles(); }, [loadStyles, managing]);
  useEffect(() => {
    setWatching(visible);
    return () => setWatching(false);
  }, [setWatching, visible]);
  const over = useFileDrop(visible, (paths) => {
    const { files } = useStudioStore.getState().draft;
    changeDraft({ files: [...new Set([...files, ...paths])] });
    focusComposer();
  });
  return <div className="studio-chats" data-studio-drop={visible ? "on" : "off"}>
    <ResizablePanelGroup {...columns} orientation="horizontal">
      {sides.flatMap((side) => [
        ...(side === "right" ? [<ResizableHandle key="handle" className="studio-layout-separator" aria-label="Breite der Chats" />] : []),
        <ResizablePanel key={side} id={`studio-chat-${side}`} {...PANE_WIDTH} className="studio-layout-pane">
          <StudioChatPane pane={besideSide === side ? "beside" : "active"} split={split}>
            <StudioConversation provider={provider} over={over} onManageStyles={() => setManaging(true)} />
          </StudioChatPane>
        </ResizablePanel>,
      ])}
    </ResizablePanelGroup>
    <StudioSkillManager />
    <StudioStyleManager open={managing} onOpenChange={setManaging} />
  </div>;
}
