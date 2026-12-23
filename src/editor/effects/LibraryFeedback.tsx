import { Play, SlidersHorizontal } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import type { LibraryFeedbackProps } from "./types/effect-library";

export function LibraryFeedback({ message, error, start, addedAfter, onPreview, onShowProperties }: LibraryFeedbackProps) {
  if (error) return <p role="alert" className="effect-library-error">{error}</p>;
  if (!message) return null;
  return <div className="effect-library-feedback">
    <p role="status">{message}</p>
    {start !== null && onPreview && <IconButton icon={<Play />} title="Ansehen" tooltip="Ab dem Beginn der Animation abspielen" size="icon-xs" onClick={() => onPreview(start)} />}
    {onShowProperties && <IconButton icon={<SlidersHorizontal />} title="Parameter bearbeiten" tooltip="Im Bereich Eigenschaften öffnen" size="icon-xs" onClick={() => onShowProperties(addedAfter)} />}
  </div>;
}
