import { m } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { childrenOf } from "../lib/studio-lists";
import { agentTasks } from "./lib/agent-tasks";
import { useStudioChat } from "./hooks/use-studio-chat";
import { StudioAgentRow } from "./StudioAgentRow";
import type { StudioAgentsProps } from "./types/studio-chat-props";
import "./studio-agents.css";

export function StudioAgents({ call, result, running }: StudioAgentsProps) {
  const { reveal } = useMotionFeedback();
  const children = useStudioChat(useShallow((state) => childrenOf(state.projects, state.activeThreadId ?? "").filter((child) => child.parent?.call === call.id)));
  const tasks = agentTasks(call, result, children);
  if (!tasks.length) return null;
  return <m.section {...reveal} className="studio-agents" aria-label="Subagenten">
    <ul>{tasks.map((task, index) => <StudioAgentRow key={`${call.id}-${index}`} task={task} running={running} />)}</ul>
  </m.section>;
}
