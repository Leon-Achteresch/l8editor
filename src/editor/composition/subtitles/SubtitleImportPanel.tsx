import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { SubtitleImportForm } from "./SubtitleImportForm";
import type { SubtitleImportProps } from "./types/subtitle-import";

export function SubtitleImportPanel(props: SubtitleImportProps) {
  return <MotionDisclosure title="Untertitel importieren" lazy>
    <SubtitleImportForm key={`${props.generation}:${props.comp.id}:${props.revision}`} {...props} />
  </MotionDisclosure>;
}
