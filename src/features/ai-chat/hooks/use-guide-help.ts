import { useEffect, useEffectEvent } from "react";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import { openChat } from "../lib/open-chat-event";

export function useGuideHelp(ready: boolean, send: (text: string) => void) {
  const offerHelp = useGuideStore((state) => state.offerHelp);
  const ask = useEffectEvent((question: string) => { openChat(); send(question); });
  useEffect(() => {
    if (!ready) return;
    offerHelp((question) => ask(question));
    return () => offerHelp(null);
  }, [ready, offerHelp]);
}
