import { useEffect, useRef, useState } from "react";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useStudioProvider } from "../hooks/use-studio-provider";
import { activeThread } from "../lib/studio-active";
import { useStudioStore } from "../lib/studio-store";
import { useStudioStyles } from "../lib/studio-styles-store";
import { useComposerFocus } from "./hooks/use-composer-focus";
import { useFileDrop } from "./hooks/use-file-drop";
import { useThreadTasks } from "./hooks/use-thread-tasks";
import { StudioComposer } from "./StudioComposer";
import { StudioProviderSetup } from "./StudioProviderSetup";
import { StudioQueue } from "./StudioQueue";
import { StudioStyleManager } from "./StudioStyleManager";
import { StudioTalk } from "./StudioTalk";
import { StudioTaskList } from "./StudioTaskList";
import "./studio-chat.css";
import "./studio-cards.css";
import "./studio-composer.css";

const CHAT_BUSY = "Wartet auf den KI-Chat im Editor";
const OTHER_CHAT = "Wartet auf einen anderen Chat";

export function StudioConversation() {
  const provider = useStudioProvider();
  const input = useRef<HTMLTextAreaElement>(null);
  const [managing, setManaging] = useState(false);
  const thread = useStudioStore(activeThread);
  const run = useStudioStore((state) => state.run);
  const change = useStudioStore((state) => state.changeDraft);
  const loadStyles = useStudioStyles((state) => state.load);
  const chatBusy = useAiActivityStore((state) => state.owner === "chat");
  const tasks = useThreadTasks(thread, run);
  useComposerFocus(input);
  useEffect(() => { void loadStyles(); }, [loadStyles, managing]);
  const over = useFileDrop((paths) => {
    const { files } = useStudioStore.getState().draft;
    change({ files: [...new Set([...files, ...paths])] });
    input.current?.focus();
  });
  const queue = thread?.queue.filter((message) => message.id !== run?.message) ?? [];
  const blocked = chatBusy ? CHAT_BUSY : run && run.thread !== thread?.id ? OTHER_CHAT : null;
  const pick = (text: string) => {
    change({ text });
    const gap = text.indexOf(": \n") >= 0 ? text.indexOf(": \n") + 2 : text.length;
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(gap, gap); });
  };
  return <div className="studio-chat" data-studio-drop="on">
    <StudioTalk onPick={pick} onLogin={provider.cli.recheck} />
    <div className="studio-dock">
      <StudioProviderSetup provider={provider} />
      {tasks.length > 0 && <StudioTaskList tasks={tasks} running={run?.thread === thread?.id} />}
      {queue.length > 0 && <StudioQueue messages={queue} blocked={blocked} />}
      <StudioComposer provider={provider} input={input} onManageStyles={() => setManaging(true)} />
    </div>
    <p className="studio-drop" data-over={over || undefined} aria-hidden={!over}>An die Nachricht anhängen</p>
    <StudioStyleManager open={managing} onOpenChange={setManaging} />
  </div>;
}
