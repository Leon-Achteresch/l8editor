import { useEffect, useEffectEvent } from "react";
import { useGuideStore } from "@/features/guide/lib/guide-store";

const CHAT_COVERS_EDITOR = "(max-width: 1300px)";

export function useGuideView(closeChat: () => void) {
  const onStart = useEffectEvent(() => { if (window.matchMedia(CHAT_COVERS_EDITOR).matches) closeChat(); });
  useEffect(() => useGuideStore.subscribe(({ request }, previous) => { if (request && request !== previous.request) onStart(); }), []);
}
