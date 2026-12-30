import { timelineTimecode } from "@/editor/timeline/lib/timeline-timecode";
import type { StudioVideoLengthProps } from "./types/studio-preview";

export function StudioVideoLength({ seconds, frameRate }: StudioVideoLengthProps) {
  return <span className="studio-video-length"><span className="sr-only">Länge </span>{timelineTimecode(seconds, frameRate)}</span>;
}
