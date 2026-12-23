import { useEffect, useEffectEvent } from "react";
import { useGuideStore } from "@/features/guide/lib/guide-store";

const CHAT_COVERS_EDITOR = "(max-width: 1300px)";

export function useGuideView(closeChat: () => void) {
  const guide = useGuideStore((state) => state.run?.status === "running" ? state.run.id : null);
  const onGuide = useEffectEvent(() => { if (window.matchMedia(CHAT_COVERS_EDITOR).matches) closeChat(); });
  useEffect(() => { if (guide) onGuide(); }, [guide]);
}
