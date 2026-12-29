import { useEffect, useEffectEvent } from "react";
import { OPEN_CHAT_EVENT } from "@/features/ai-chat/lib/open-chat-event";

export function useOpenChat(open: () => void) {
  const onOpen = useEffectEvent(open);
  useEffect(() => {
    const listen = () => onOpen();
    window.addEventListener(OPEN_CHAT_EVENT, listen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, listen);
  }, []);
}
