import { CHAT_CARDS } from "@/features/ai-chat/lib/chat-cards";
import { useStudioStore } from "../lib/studio-store";
import { ASK_USER_TOOL } from "../lib/studio-tools";
import { StudioQuestionCard } from "./StudioQuestionCard";
import type { StudioCardViewProps } from "./types/studio-chat-props";

export function StudioCardView({ item, running, open, queuedAnswer }: StudioCardViewProps) {
  const { call, result } = item;
  const answerCard = useStudioStore((state) => state.answerCard);
  const answer = (content: string) => {
    answerCard(call.id, content);
    document.querySelector<HTMLElement>(".studio-composer textarea")?.focus();
  };
  if (call.name === ASK_USER_TOOL) return result?.is_error ? null : <StudioQuestionCard id={call.id} input={call.input} answer={result?.content ?? queuedAnswer} open={open} onAnswer={answer} />;
  const Card = CHAT_CARDS.get(call.name);
  return Card ? <Card call={call} result={result} arriving={running} busy={!open} onAnswer={answer} /> : null;
}
