import type { ClipboardEvent } from "react";
import { toast } from "@/lib/toast";
import { useStudioStore } from "../../lib/studio-store";
import { imageBlock, imageFiles } from "../lib/pasted-images";

const MAX_IMAGES = 6;

export function usePastedImages() {
  const change = useStudioStore((state) => state.changeDraft);
  return (event: ClipboardEvent) => {
    const files = imageFiles(event.clipboardData);
    if (!files.length) return;
    event.preventDefault();
    const thread = useStudioStore.getState().activeThreadId;
    Promise.all(files.map(imageBlock)).then((blocks) => {
      const { draft, activeThreadId } = useStudioStore.getState();
      if (activeThreadId !== thread) return;
      const images = [...draft.images, ...blocks];
      if (images.length > MAX_IMAGES) toast.info(`Höchstens ${MAX_IMAGES} Bilder je Nachricht.`);
      change({ images: images.slice(0, MAX_IMAGES) });
    }).catch((cause: unknown) => {
      console.error("Das Bild konnte nicht eingefügt werden.", cause);
      toast.error("Das Bild konnte nicht eingefügt werden.");
    });
  };
}
