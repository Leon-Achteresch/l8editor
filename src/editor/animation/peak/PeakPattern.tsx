import { PeakPatternDialog } from "./PeakPatternDialog";
import { peakPathSchema } from "./lib/peak-pattern";
import type { PeakPatternProps } from "./types/peak-pattern";
import "./peak-pattern.css";

export function PeakPattern({ property, context, dirty }: PeakPatternProps) {
  const path = peakPathSchema.safeParse(property.path);
  if (!path.success || property.expression !== undefined) return null;

  const scope = JSON.stringify([
    context.projectGeneration, context.revision, context.comp, context.layer, context.time,
    context.start, context.stretch, context.frameRate, context.duration, context.locked,
    context.selectedKeys, context.selectedLayerCount, property,
  ]);

  return <PeakPatternDialog key={scope} property={property} context={context} path={path.data} dirty={dirty} />;
}
