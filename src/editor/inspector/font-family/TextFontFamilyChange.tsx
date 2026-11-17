import { FontFamilyBatch } from "./batch/FontFamilyBatch";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { FontFamilyPlan } from "./FontFamilyPlan";
import type { TextFontFamilyProps } from "./types/font-family";
import "./font-family.css";

export function TextFontFamilyChange(props: TextFontFamilyProps) {
  const { context, property } = props;
  const key = JSON.stringify([context.projectGeneration, context.revision, context.comp, context.layer, context.time, property]);
  return <MotionDisclosure title="Schriftfamilie zuordnen" lazy className="text-font-family-change">
    <FontFamilyBatch key={`batch:${context.projectGeneration}`} {...props} />
    <FontFamilyPlan key={key} {...props} />
  </MotionDisclosure>;
}
