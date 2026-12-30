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
      change(({ images }) => {
        if (images.length + blocks.length > MAX_IMAGES) toast.info(`Höchstens ${MAX_IMAGES} Bilder je Nachricht.`);
        return { images: [...images, ...blocks].slice(0, MAX_IMAGES) };
      }, key);
    }).catch((cause: unknown) => {
      console.error("Das Bild konnte nicht eingefügt werden.", cause);
      toast.error("Das Bild konnte nicht eingefügt werden.");
    });
  };
}
