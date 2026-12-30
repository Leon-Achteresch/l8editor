import type { ReactNode } from "react";
import type { ToolResultBlock, ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import type { StudioContext } from "../../types/studio-context";
import type { StudioProblem } from "../../types/studio-problem";
import type { StudioProvider } from "../../types/studio-provider";
import type { StudioApprovalRequest, StudioRun } from "../../types/studio-run";
import type { StudioQueuedMessage, StudioVersion } from "../../types/studio-thread";
import type { StudioExport, StudioRequest, StudioTurnItem, StudioTurnModel, StudioWorkEntry, StudioWorkStepEntry } from "./studio-turn-model";

export interface StudioConversationProps {
  provider: StudioProvider;
  over: boolean;
  onManageStyles: () => void;
}

export interface StudioTurnViewProps {
  turn: StudioTurnModel;
  currentVersion: string | null;
  changedVersion: string | null;
  changeNote: string | null;
  openCard: string | null;
  queuedAnswer: StudioQueuedMessage | null;
  locked: boolean;
}

export interface StudioTurnItemViewProps {
  item: StudioTurnItem;
  turn: StudioTurnModel;
  openCard: string | null;
  queuedAnswer: StudioQueuedMessage | null;
}

export interface StudioAgentsProps {
  call: ToolUseBlock;
  result: ToolResultBlock | undefined;
  running: boolean;
}

export interface StudioAgentTask {
  title: string;
  child: string | null;
  text: string;
  seconds: number | null;
  error: string | null;
  stopped: boolean;
}

export interface StudioAgentLook {
  state: "queued" | "waiting" | "running" | "failed" | "stopped" | "idle" | "done";
  listed: boolean;
  title: string;
  step: string;
  time: number | null;
  picture: string | null;
  stopping: boolean;
}

export interface StudioAgentRowProps {
  task: StudioAgentTask;
  running: boolean;
}

export interface StudioRequestBubbleProps {
  request: StudioRequest;
}

export interface StudioContextChipsProps {
  context: StudioContext;
  files?: string[];
}

export interface StudioChipProps {
  icon: ReactNode;
  children: string;
  detail?: string;
  onRemove?: () => void;
}

export interface StudioWorkLogProps {
  entries: StudioWorkEntry[];
  running: boolean;
  duration: number | null;
}

export interface StudioSceneFaultProps {
  text: string;
  running: boolean;
}

export interface StudioWorkStepProps {
  entry: StudioWorkStepEntry;
  running: boolean;
}

export interface StudioSheetImageProps {
  image: string;
  label: string;
}

export interface StudioRunStatusProps {
  run: StudioRun;
  label: string;
}

export interface StudioCardViewProps {
  item: Extract<StudioTurnItem, { kind: "card" }>;
  running: boolean;
  open: boolean;
  queuedAnswer: string | null;
}

export interface StudioQuestionCardProps {
  id: string;
  input: unknown;
  answer: string | null;
  open: boolean;
  onAnswer: (content: string) => void;
}

export interface StudioQuestionProps {
  question: { question: string; options: string[]; multiple: boolean };
  value: string[];
  own: string;
  onChange: (value: string[], own: string) => void;
}

export interface StudioApprovalCardProps {
  approval: StudioApprovalRequest;
  onAnswer: (approve: boolean) => void;
}

export interface StudioFontConsentProps {
  args: unknown;
}

export interface StudioVersionCardProps {
  version: StudioVersion;
  current: boolean;
  note: string | null;
  locked: boolean;
}

export interface StudioExportCardProps {
  exported: StudioExport;
  image: string | null;
}

export interface StudioSpeechModelProps {
  thread: string;
  onReady?: () => void;
}

export interface StudioProblemNoticeProps {
  problem: StudioProblem;
  progressed: boolean;
  queued: boolean;
  loginLabel: string;
  onLogin: () => void;
}

export interface StudioNoticeProps {
  message: string;
  action: string;
  onAction: () => void;
  other: string;
  onOther: () => void;
}

export interface StudioQueueProps {
  messages: StudioQueuedMessage[];
  blocked: string | null;
}

export interface StudioQueueRowProps {
  message: StudioQueuedMessage;
  position: number;
  count: number;
  running: boolean;
  onGrab: (id: string) => void;
}

export interface StudioScrollButtonProps {
  shown: boolean;
  onClick: () => void;
}
