import { useEffect, useEffectEvent } from "react";
import { useReferenceVideo } from "@/features/ai-chat/reference/hooks/use-reference-video";
import { referenceText, sentSheet } from "@/features/ai-chat/reference/lib/reference-message";
import type { ReferenceController } from "@/features/ai-chat/reference/types/reference-panel";
import { draftKey } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";

export function useDraftReference(): ReferenceController {
  const reference = useReferenceVideo();
  const { video, wish } = reference;
  const key = useStudioStore(draftKey);
  const kept = useStudioStore((state) => state.draft.reference !== null);
  const change = useStudioStore((state) => state.changeDraft);
  const forget = useEffectEvent(reference.clear);
  useEffect(() => () => forget(), [key]);
  useEffect(() => {
    if (!video) return;
    const sheet = sentSheet(video, wish);
    change({ reference: { text: referenceText(video, wish), image: sheet ? { type: "image", media_type: sheet.mediaType, data: sheet.data } : null } });
  }, [video, wish, change]);
  useEffect(() => { if (!kept) forget(); }, [kept]);
  return { ...reference, clear: () => { reference.clear(); change({ reference: null }); } };
}
