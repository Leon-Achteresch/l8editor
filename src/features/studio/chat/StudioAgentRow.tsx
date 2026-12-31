import { Bot, Columns2, Square } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { useStudioStore } from "../lib/studio-store";
import { AGENT_LABELS, useAgentState } from "./hooks/use-agent-state";
import { formatDuration } from "./lib/format-duration";
import type { StudioAgentRowProps } from "./types/studio-chat-props";

const MARKED = new Set(["queued", "waiting", "running", "failed"]);

export function StudioAgentRow({ task, running }: StudioAgentRowProps) {
  const { child } = task;
  const { openThread, openBeside, stopThread } = useStudioStore.getState();
  const { state, listed, title, step, time, picture, stopping } = useAgentState(task, running);
  const working = state === "running" || state === "waiting";
  return <li className="studio-agent" data-state={state}>
    <Button variant="ghost" className="studio-agent-open" disabled={!listed} aria-label={`${title}, ${AGENT_LABELS[state]}. Chat öffnen`} onClick={() => { if (child !== null) void openThread(child); }}>
      <span className="studio-agent-picture">{picture ? <img src={`data:image/png;base64,${picture}`} alt="" /> : <Bot size={16} strokeWidth={1.75} aria-hidden="true" />}</span>
      <span className="studio-agent-text">
        <span>{MARKED.has(state) && <i className="studio-thread-state" data-state={state} aria-hidden="true" />}<strong>{title}</strong>{time !== null && <time>{formatDuration(time)}</time>}</span>
        <small className={state === "running" ? "studio-shimmer" : undefined}>{step}</small>
      </span>
    </Button>
    <span className="studio-agent-actions">
      {working && child !== null && <IconButton size="icon-sm" icon={<Square size={11} fill="currentColor" />} title={`${title} stoppen`} tooltip="Nur diesen Subagenten anhalten" tooltipSide="top" disabled={stopping} onClick={() => void stopThread(child)} />}
      {listed && child !== null && <IconButton size="icon-sm" icon={<Columns2 size={14} />} title={`${title} daneben öffnen`} tooltip="Neben diesem Chat zeigen" tooltipSide="top" onClick={() => void openBeside(child)} />}
    </span>
  </li>;
}
