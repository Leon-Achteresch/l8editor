import { useEffect, useEffectEvent } from "react";
import { useReferenceVideo } from "@/features/ai-chat/reference/hooks/use-reference-video";
import { referenceText, sentSheet } from "@/features/ai-chat/reference/lib/reference-message";
import type { ReferenceController } from "@/features/ai-chat/reference/types/reference-panel";
import { draftKey } from "../../lib/studio-state";
import { useStudioChat } from "./use-studio-chat";

export function useDraftReference(): ReferenceController {
  const reference = useReferenceVideo();
  const { video, wish } = reference;
  const key = useStudioChat(draftKey);
  const kept = useStudioChat((state) => state.draft.reference !== null);
  const change = useStudioChat((state) => state.changeDraft);
  const forget = useEffectEvent(reference.clear);
  const attach = useEffectEvent((attached: NonNullable<typeof video>, asked: typeof wish) => {
    const sheet = sentSheet(attached, asked);
    change({ reference: { text: referenceText(attached, asked), image: sheet ? { type: "image", media_type: sheet.mediaType, data: sheet.data } : null } }, key);
  });
  useEffect(() => () => forget(), [key]);
  useEffect(() => { if (video) attach(video, wish); }, [video, wish]);
  useEffect(() => { if (!kept) forget(); }, [kept]);
  return { ...reference, clear: () => { reference.clear(); change({ reference: null }, key); } };
}
