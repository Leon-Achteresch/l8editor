import { AnimatePresence } from "motion/react";
import { useRef } from "react";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useRecordingStore } from "@/stores/recording-store";
import { activeApproval, activeThread } from "../lib/studio-active";
import { projectIsBusy } from "../lib/studio-queue";
import { runOf } from "../lib/studio-runs";
import { useStudioStore } from "../lib/studio-store";
import { useComposerFocus } from "./hooks/use-composer-focus";
import { useKeptFocus } from "./hooks/use-kept-focus";
import { useThreadTasks } from "./hooks/use-thread-tasks";
import { startedText } from "./lib/starting-points";
import { useStudioChat, useStudioPane } from "./hooks/use-studio-chat";
import { typeOver } from "./lib/type-over";
import { StudioApprovalCard } from "./StudioApprovalCard";
import { StudioComposer } from "./StudioComposer";
import { StudioProviderSetup } from "./StudioProviderSetup";
import { StudioQueue } from "./StudioQueue";
import { StudioStartingPoints } from "./StudioStartingPoints";
import { StudioTalk } from "./StudioTalk";
import { StudioTaskList } from "./StudioTaskList";
import type { StudioConversationProps } from "./types/studio-chat-props";
import "./studio-chat.css";
import "./studio-cards.css";
import "./studio-composer.css";

const CHAT_BUSY = "Wartet auf den KI-Chat im Editor";
const OTHER_CHAT = "Wartet auf einen anderen Chat";
const MEMORY = "Wartet auf freien Arbeitsspeicher";
const NO_PROVIDER = "Wartet auf einen Anbieter";
const RECORDING = "Wartet, bis die Tonaufnahme fertig ist";

export function StudioConversation({ provider, over, onManageStyles }: StudioConversationProps) {
  const pane = useStudioPane();
  const input = useRef<HTMLTextAreaElement>(null);
  const thread = useStudioChat(activeThread);
  const fresh = useStudioChat((state) => state.activeThreadId === null);
  const run = useStudioChat((state) => runOf(state, state.activeThreadId));
  const taken = useStudioChat((state) => state.run !== null);
  const cramped = useStudioChat((state) => state.shortOfMemory && !projectIsBusy(state, activeThread(state)?.project ?? null));
  const approval = useStudioChat(activeApproval);
  const answerApproval = useStudioChat((state) => state.answerApproval);
  const targeted = useStudioChat((state) => state.target !== null);
  const change = useStudioChat((state) => state.changeDraft);
  const chatBusy = useAiActivityStore((state) => state.owner === "chat");
  const recording = useRecordingStore((state) => state.recording);
  const tasks = useThreadTasks(thread, run);
  useComposerFocus(input);
  const keptFocus = useKeptFocus(input);
  const queue = thread?.queue.filter((message) => message.id !== run?.message) ?? [];
  const blocked = run ? null : recording ? RECORDING : chatBusy ? CHAT_BUSY : taken ? cramped ? MEMORY : OTHER_CHAT : targeted ? null : NO_PROVIDER;
  const pick = (start: string) => {
    const written = useStudioStore.getState().draft.text;
    const { insert, replaced, caret } = startedText(written, start);
    if (!input.current || !typeOver(input.current, insert, replaced)) change({ text: insert + written.slice(replaced) });
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(caret, caret); });
  };
  return <div className="studio-chat" data-pane={pane} data-fresh={fresh || undefined} {...keptFocus}>
    <StudioTalk loginLabel={provider.viaCli ? "Anmeldung prüfen" : "Zugang ändern"} onLogin={provider.changeLogin} />
    <div className="studio-dock">
      <StudioProviderSetup provider={provider} />
      <div className="studio-tray">
        {approval && <StudioApprovalCard key={approval.request.id} approval={approval} onAnswer={(approve) => answerApproval(approval.request.id, approve)} />}
        {tasks.length > 0 && <StudioTaskList tasks={tasks} running={run !== null} />}
        {queue.length > 0 && <StudioQueue messages={queue} blocked={blocked} />}
      </div>
      <StudioComposer provider={provider} input={input} onManageStyles={onManageStyles} />
    </div>
    <AnimatePresence initial={false}>{fresh && <StudioStartingPoints onPick={pick} />}</AnimatePresence>
    <p className="studio-drop" data-over={(over && pane === "active") || undefined} aria-hidden={!over}>An die Nachricht anhängen</p>
  </div>;
}
