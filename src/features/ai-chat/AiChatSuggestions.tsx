import { AnimatePresence, m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { AiChatSuggestionsProps } from "./types/ai-chat-suggestions";

export function AiChatSuggestions({ suggestions, onPick }: AiChatSuggestionsProps) {
  const { reveal } = useMotionFeedback();
  return <ul className="ai-chat-suggestions" aria-label="Vorschläge">
    <AnimatePresence initial={false} mode="popLayout">
      {suggestions.map((text) => <m.li key={text} {...reveal}>
        <Button variant="outline" size="sm" onClick={() => onPick(text)}>{text}</Button>
      </m.li>)}
    </AnimatePresence>
  </ul>;
}
