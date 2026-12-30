import type { ClipboardEvent } from "react";
import { toast } from "@/lib/toast";
import { draftKey } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import { imageBlock, imageFiles } from "../lib/pasted-images";

const MAX_IMAGES = 6;

export function usePastedImages() {
  const change = useStudioStore((state) => state.changeDraft);
  return (event: ClipboardEvent) => {
    const files = imageFiles(event.clipboardData);
    if (!files.length) return;
    event.preventDefault();
    const key = draftKey(useStudioStore.getState());
    Promise.all(files.map(imageBlock)).then((blocks) => {
      const now = useStudioStore.getState();
      if (draftKey(now) !== key) return;
      const images = [...now.draft.images, ...blocks];
      if (images.length > MAX_IMAGES) toast.info(`Höchstens ${MAX_IMAGES} Bilder je Nachricht.`);
      change({ images: images.slice(0, MAX_IMAGES) });
    }).catch((cause: unknown) => {
      console.error("Das Bild konnte nicht eingefügt werden.", cause);
      toast.error("Das Bild konnte nicht eingefügt werden.");
    });
  };
}
