import { X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { IconButton } from "@/components/interaction/IconButton";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { referenceSummary } from "./lib/reference-format";
import { MIN_RANGE_SECONDS } from "./lib/reference-range";
import { ReferenceContents } from "./ReferenceContents";
import { ReferenceError } from "./ReferenceError";
import { ReferenceProgress } from "./ReferenceProgress";
import { ReferenceRangeField } from "./ReferenceRangeField";
import { ReferenceWishFields } from "./ReferenceWishFields";
import type { ReferenceCardProps } from "./types/reference-panel";
import "./reference.css";

export function ReferenceCard({ reference, cost = true }: ReferenceCardProps) {
  const { reveal } = useMotionFeedback();
  const { path, video, range, reading, error, wish } = reference;
  const replacing = reading !== null && reading.path !== path;
  return <AnimatePresence>{(video || reading || error) && <m.section key="reference" className="ai-reference" aria-label="Stilvorlage" {...reveal}>
    {error && <ReferenceError message={error} onChoose={() => void reference.choose()} onClose={reference.dismissError} />}
    {reading && <ReferenceProgress name={reading.name} progress={reading.progress} onCancel={reference.cancel} />}
    {video && !reading && <div className="ai-reference-row">
      <img src={`data:${video.sheet.mediaType};base64,${video.sheet.data}`} alt="" />
      <div className="ai-reference-title"><strong title={video.name}>{video.name}</strong><span>{referenceSummary(video, wish)}</span></div>
      <IconButton icon={<X size={14} />} title="Stilvorlage entfernen" tooltip="Stilvorlage entfernen" tooltipSide="top" size="icon-sm" onClick={reference.clear} />
    </div>}
    {video && !replacing && <>
      {!video.still && video.duration > MIN_RANGE_SECONDS && <ReferenceRangeField duration={video.duration} range={range ?? video} onChange={reference.selectRange} />}
      <ReferenceWishFields wish={wish} onChange={reference.changeWish} />
      <ReferenceContents video={video} wish={wish} cost={cost} onImagesChange={(images) => reference.changeWish({ images })} />
    </>}
  </m.section>}</AnimatePresence>;
}
