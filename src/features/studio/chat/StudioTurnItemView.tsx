import { Palette } from "lucide-react";
import { AiMarkdown } from "@/features/ai-chat/AiMarkdown";
import { StudioAgents } from "./StudioAgents";
import { StudioCardView } from "./StudioCardView";
import { StudioSkillSuggestion } from "../skills/StudioSkillSuggestion";
import { StudioExportCard } from "./StudioExportCard";
import { StudioWorkLog } from "./StudioWorkLog";
import type { StudioTurnItemViewProps } from "./types/studio-chat-props";

export function StudioTurnItemView({ item, turn, openCard, queuedAnswer }: StudioTurnItemViewProps) {
  const { answer, running, versions } = turn;
  if (item.kind === "work") return <StudioWorkLog entries={item.entries} running={running} duration={answer?.workedUntil ? answer.workedUntil - answer.startedAt : null} />;
  if (item.kind === "text") return <AiMarkdown text={item.text} />;
  if (item.kind === "agents") return <StudioAgents call={item.call} result={item.result} running={running} />;
  if (item.kind === "suggestion") return <StudioSkillSuggestion source={item.source} reason={item.reason} />;
  if (item.kind === "note") return <p className="studio-remark">{item.text}</p>;
  if (item.kind === "export") return <StudioExportCard exported={item.exported} image={versions.at(-1)?.image ?? null} />;
  if (item.kind === "style") return <p className="studio-remark"><Palette size={12} aria-hidden="true" />Stil „{item.name}“ gespeichert. Mit # benutzt du ihn wieder.</p>;
  const chosen = queuedAnswer?.call === item.call.id ? queuedAnswer.text : null;
  return <StudioCardView item={item} running={running} open={openCard === item.call.id && chosen === null} queuedAnswer={chosen} />;
}
