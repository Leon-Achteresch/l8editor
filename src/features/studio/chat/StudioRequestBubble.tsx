import { Clapperboard, ImageIcon } from "lucide-react";
import { StudioChip } from "./StudioChip";
import { StudioContextChips } from "./StudioContextChips";
import type { StudioContext } from "../types/studio-context";
import type { StudioRequestBubbleProps } from "./types/studio-chat-props";

const NO_CONTEXT: StudioContext = { media: [], notes: [], styles: [], layers: [], skills: [], fonts: [] };

export function StudioRequestBubble({ request }: StudioRequestBubbleProps) {
  const { text, context, images, lostImages, files, reference } = request;
  return <div className="studio-request">
    <h3 className="sr-only">Du</h3>
    {(images.length > 0 || lostImages > 0 || reference) && <div className="studio-request-images">
      {images.map((image, index) => <img key={index} src={`data:${image.media_type};base64,${image.data}`} alt={reference ? "Bilder der Stilvorlage" : `Bild ${index + 1}`} />)}
      {reference && <StudioChip icon={<Clapperboard size={12} aria-hidden="true" />}>{reference}</StudioChip>}
      {lostImages > 0 && !reference && <StudioChip icon={<ImageIcon size={12} aria-hidden="true" />}>{lostImages === 1 ? "1 Bild" : `${lostImages} Bilder`}</StudioChip>}
    </div>}
    <StudioContextChips context={context ?? NO_CONTEXT} files={files} />
    {text && <p className="studio-request-text">{text}</p>}
  </div>;
}
