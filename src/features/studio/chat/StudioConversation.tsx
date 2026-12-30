import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useRecordingStore } from "@/stores/recording-store";
import { useStudioProvider } from "../hooks/use-studio-provider";
import { activeApproval, activeThread } from "../lib/studio-active";
import { useStudioStore } from "../lib/studio-store";
import { useStudioStyles } from "../lib/studio-styles-store";
import { useComposerFocus } from "./hooks/use-composer-focus";
import { useFileDrop } from "./hooks/use-file-drop";
import { useKeptFocus } from "./hooks/use-kept-focus";
import { useThreadTasks } from "./hooks/use-thread-tasks";
import { startedText } from "./lib/starting-points";
import { typeOver } from "./lib/type-over";
import { StudioApprovalCard } from "./StudioApprovalCard";
import { StudioComposer } from "./StudioComposer";
import { StudioProviderSetup } from "./StudioProviderSetup";
import { StudioQueue } from "./StudioQueue";
import { StudioStartingPoints } from "./StudioStartingPoints";
import { StudioStyleManager } from "./StudioStyleManager";
import { StudioTalk } from "./StudioTalk";
import { StudioTaskList } from "./StudioTaskList";
import "./studio-chat.css";
import "./studio-cards.css";
import "./studio-composer.css";

const CHAT_BUSY = "Wartet auf den KI-Chat im Editor";
const OTHER_CHAT = "Wartet auf einen anderen Chat";
const NO_PROVIDER = "Wartet auf einen Anbieter";
const RECORDING = "Wartet, bis die Tonaufnahme fertig ist";

export function StudioConversation() {
  const visible = useEditorVisible();
  const provider = useStudioProvider();
  const input = useRef<HTMLTextAreaElement>(null);
  const [managing, setManaging] = useState(false);
  const thread = useStudioStore(activeThread);
  const fresh = useStudioStore((state) => state.activeThreadId === null);
  const run = useStudioStore((state) => state.run);
  const approval = useStudioStore(activeApproval);
  const answerApproval = useStudioStore((state) => state.answerApproval);
  const targeted = useStudioStore((state) => state.target !== null);
  const change = useStudioStore((state) => state.changeDraft);
  const loadStyles = useStudioStyles((state) => state.load);
  const chatBusy = useAiActivityStore((state) => state.owner === "chat");
  const recording = useRecordingStore((state) => state.recording);
  const tasks = useThreadTasks(thread, run);
  useComposerFocus(input);
  const keptFocus = useKeptFocus(input);
  useEffect(() => { void loadStyles(); }, [loadStyles, managing]);
  const over = useFileDrop(visible, (paths) => {
    const { files } = useStudioStore.getState().draft;
    change({ files: [...new Set([...files, ...paths])] });
    input.current?.focus();
  });
  const queue = thread?.queue.filter((message) => message.id !== run?.message) ?? [];
  const blocked = recording && !run ? RECORDING : chatBusy ? CHAT_BUSY : run && run.thread !== thread?.id ? OTHER_CHAT : targeted || run ? null : NO_PROVIDER;
  const pick = (start: string) => {
    const written = useStudioStore.getState().draft.text;
    const { insert, replaced, caret } = startedText(written, start);
    if (!input.current || !typeOver(input.current, insert, replaced)) change({ text: insert + written.slice(replaced) });
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(caret, caret); });
  };
  return <div className="studio-chat" data-fresh={fresh || undefined} data-studio-drop={visible ? "on" : "off"} {...keptFocus}>
    <StudioTalk loginLabel={provider.viaCli ? "Anmeldung prüfen" : "Zugang ändern"} onLogin={provider.changeLogin} />
    <div className="studio-dock">
      <StudioProviderSetup provider={provider} />
      <div className="studio-tray">
        {approval && <StudioApprovalCard key={approval.request.id} approval={approval} onAnswer={(approve) => answerApproval(approval.request.id, approve)} />}
        {tasks.length > 0 && <StudioTaskList tasks={tasks} running={run?.thread === thread?.id} />}
        {queue.length > 0 && <StudioQueue messages={queue} blocked={blocked} />}
      </div>
      <StudioComposer provider={provider} input={input} onManageStyles={() => setManaging(true)} />
    </div>
    <AnimatePresence initial={false}>{fresh && <StudioStartingPoints onPick={pick} />}</AnimatePresence>
    <p className="studio-drop" data-over={over || undefined} aria-hidden={!over}>An die Nachricht anhängen</p>
    <StudioStyleManager open={managing} onOpenChange={setManaging} />
  </div>;
}
