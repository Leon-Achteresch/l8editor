import { X } from "lucide-react";
import type { SyntheticEvent } from "react";
import { useRecordingStore } from "@/stores/recording-store";
import { IconButton } from "@/components/interaction/IconButton";
import { useStudioStore } from "../lib/studio-store";
import { recordingBlocks } from "../shell/lib/leave-workspace";
import { threadHeading } from "../shell/lib/thread-heading";
import { threadState } from "../shell/lib/thread-state";
import { StudioThreadTitle } from "../shell/StudioThreadTitle";
import { StudioThreadState } from "../shell/StudioThreadState";
import { StudioPaneContext } from "./lib/studio-pane";
import type { StudioChatPaneProps } from "./types/studio-pane";

export function StudioChatPane({ pane, split, children }: StudioChatPaneProps) {
  const beside = pane === "beside";
  const id = useStudioStore((state) => beside ? state.beside?.thread ?? null : state.activeThreadId);
  const project = useStudioStore((state) => beside ? state.beside?.project ?? null : state.newThreadProject);
  const title = useStudioStore((state) => threadHeading({ ...state, activeThreadId: id, newThreadProject: project }).title);
  const mark = useStudioStore((state) => id === null ? null : threadState({ id, unread: false }, state));
  const locked = useRecordingStore((state) => state.recording) && beside;
  const { focusBeside, closeBeside } = useStudioStore.getState();
  const takeFocus = ({ currentTarget }: SyntheticEvent) => {
    if (!beside) return;
    const { activeElement } = document;
    if (activeElement instanceof HTMLElement && !currentTarget.contains(activeElement)) activeElement.blur();
    focusBeside();
  };
  const close = () => {
    if (!beside && recordingBlocks()) return;
    if (!beside) focusBeside();
    closeBeside();
  };
  return <StudioPaneContext value={pane}>
    <section className="studio-chat-pane" data-pane={split ? pane : undefined} aria-label={split ? `Chat ${title}` : undefined} inert={locked} onPointerDownCapture={takeFocus} onFocusCapture={takeFocus}>
      {split && <header>
        <StudioThreadState state={mark} />
        <StudioThreadTitle withProject={false} />
        <IconButton size="icon-xs" icon={<X size={13} />} title={`${title} schließen`} tooltip="Nur diese Ansicht schließen" onClick={close} />
      </header>}
      {children}
    </section>
  </StudioPaneContext>;
}
