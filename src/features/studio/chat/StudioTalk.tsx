import { Spinner } from "@/components/ui/spinner";
import { AiChatNotice } from "@/features/ai-chat/AiChatNotice";
import { activeThread } from "../lib/studio-active";
import { threadCard } from "../lib/studio-card";
import { endsConversation } from "../lib/studio-messages";
import { useStudioStore } from "../lib/studio-store";
import type { StudioTalkProps } from "./types/studio-talk";
import type { StudioTurnModel } from "./types/studio-turn-model";
import { useCurrentVersion } from "./hooks/use-current-version";
import { useRunAnnouncement } from "./hooks/use-run-announcement";
import { useStudioTurns } from "./hooks/use-studio-turns";
import { useTalkScroll } from "./hooks/use-talk-scroll";
import { changeNote } from "./lib/change-note";
import { runLabel } from "./lib/run-label";
import { speechModelMissing } from "./lib/speech-missing";
import { StudioApprovalCard } from "./StudioApprovalCard";
import { StudioEmptyState } from "./StudioEmptyState";
import { StudioProblemNotice } from "./StudioProblemNotice";
import { StudioRunStatus } from "./StudioRunStatus";
import { StudioScrollButton } from "./StudioScrollButton";
import { StudioSpeechModel } from "./StudioSpeechModel";
import { StudioTurnView } from "./StudioTurnView";

function versionIn({ versions }: StudioTurnModel, id: string | null) {
  return versions.some((version) => version.id === id) ? id : null;
}

export function StudioTalk({ onPick, loginLabel, onLogin }: StudioTalkProps) {
  const activeId = useStudioStore((state) => state.activeThreadId);
  const thread = useStudioStore(activeThread);
  const run = useStudioStore((state) => state.run?.thread === state.activeThreadId ? state.run : null);
  const locked = useStudioStore((state) => state.run !== null);
  const approval = useStudioStore((state) => state.approvals.find((candidate) => candidate.thread === state.activeThreadId));
  const problem = useStudioStore((state) => activeId === null ? undefined : state.problems[activeId]);
  const loadError = useStudioStore((state) => state.loadError);
  const openThread = useStudioStore((state) => state.openThread);
  const answerApproval = useStudioStore((state) => state.answerApproval);
  const { turns, current: expected } = useStudioTurns(thread, run);
  const { current, changed } = useCurrentVersion(thread, expected);
  const note = useStudioStore((state) => thread && changed !== null ? changeNote(thread, changed, state.projects) : null);
  const announcement = useRunAnnouncement(thread, run, approval, problem !== undefined);
  const { log, column, away, onScroll, jump } = useTalkScroll(activeId);
  const card = thread && !run ? threadCard(thread)?.id ?? null : null;
  const queuedAnswer = thread?.queue.find((message) => message.kind === "answer") ?? null;
  const goesOn = thread?.queue.some((message) => message.kind !== "message" && message.state === "planned") === true;
  const last = thread?.transcript.messages.at(-1);
  const progressed = last !== undefined && (last.role === "assistant" || last.content.some((block) => block.type === "tool_result") || endsConversation(last));
  const loading = activeId !== null && !thread && !loadError;
  return <div className="studio-talk">
    <p className="sr-only" role="status">{announcement}</p>
    <div ref={log} className="studio-log" role="region" aria-label="Verlauf" aria-busy={run !== null} tabIndex={0} onScroll={onScroll}>
      <div ref={column} className="studio-column">
        {activeId === null && <StudioEmptyState onPick={onPick} />}
        {loading && <p className="studio-run-status"><Spinner aria-hidden="true" />Chat wird geladen …</p>}
        {loadError && activeId !== null && <AiChatNotice message={loadError} onAction={() => void openThread(activeId)} />}
        {turns.map((turn, index) => <StudioTurnView key={turn.key} turn={turn} currentVersion={versionIn(turn, current)} changedVersion={versionIn(turn, changed)} changeNote={note} openCard={index === turns.length - 1 ? card : null} queuedAnswer={index === turns.length - 1 ? queuedAnswer : null} locked={locked} />)}
        {approval && <StudioApprovalCard key={approval.request.id} approval={approval} onAnswer={(approve) => answerApproval(approval.request.id, approve)} />}
        {run && thread && !approval && <StudioRunStatus run={run} label={runLabel(run, thread)} />}
        {!run && !goesOn && activeId !== null && speechModelMissing(turns.at(-1)) && <StudioSpeechModel key={activeId} thread={activeId} />}
        {problem && <StudioProblemNotice problem={problem} progressed={progressed} queued={goesOn} loginLabel={loginLabel} onLogin={onLogin} />}
      </div>
    </div>
    <StudioScrollButton shown={away} onClick={jump} />
  </div>;
}
