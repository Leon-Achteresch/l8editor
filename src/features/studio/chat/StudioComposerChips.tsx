import { Clapperboard, ImageIcon, Layers, MessageSquareText, Palette } from "lucide-react";
import { referenceLabel } from "@/features/ai-chat/reference/lib/reference-message";
import { fileName } from "@/lib/file-name";
import { useStudioStore } from "../lib/studio-store";
import { fileKind, mediaIcon } from "./lib/media-icon";
import { noteChip } from "./lib/note-label";
import { StudioChip } from "./StudioChip";
import type { StudioComposerChipsProps } from "./types/studio-composer";

export function StudioComposerChips({ hideReference }: StudioComposerChipsProps) {
  const { files, images, media, notes, styles, layers, reference } = useStudioStore((state) => state.draft);
  const change = useStudioStore((state) => state.changeDraft);
  const removeNote = useStudioStore((state) => state.removeNote);
  const shownReference = hideReference ? null : reference;
  if (!shownReference && ![files, images, media, notes, styles, layers].some((list) => list.length > 0)) return null;
  return <div className="studio-chips studio-composer-chips" role="group" aria-label="Angehängt">
    {shownReference && <StudioChip icon={<Clapperboard size={12} aria-hidden="true" />} onRemove={() => change({ reference: null })}>{referenceLabel(shownReference.text)}</StudioChip>}
    {files.map((path) => <StudioChip key={path} icon={mediaIcon(fileKind(path))} detail={path} onRemove={() => change({ files: files.filter((file) => file !== path) })}>{fileName(path)}</StudioChip>)}
    {images.map((image, index) => <StudioChip key={`image-${index}`} icon={image.data ? <img src={`data:${image.media_type};base64,${image.data}`} alt="" /> : <ImageIcon size={12} aria-hidden="true" />} onRemove={() => change({ images: images.filter((_, position) => position !== index) })}>{`Bild ${index + 1}`}</StudioChip>)}
    {media.map((item) => <StudioChip key={`media-${item.item}`} icon={mediaIcon(item.kind)} onRemove={() => change({ media: media.filter((known) => known.item !== item.item) })}>{item.name}</StudioChip>)}
    {notes.map((note, index) => <StudioChip key={note.id} icon={<MessageSquareText size={12} aria-hidden="true" />} detail={`Notiz ${index + 1}: ${noteChip(note)}`} onRemove={() => removeNote(note.id)}>{`${index + 1} · ${noteChip(note)}`}</StudioChip>)}
    {layers.map((layer) => <StudioChip key={`${layer.comp}-${layer.layer}`} icon={<Layers size={12} aria-hidden="true" />} onRemove={() => change({ layers: layers.filter((known) => known.comp !== layer.comp || known.layer !== layer.layer) })}>{layer.name}</StudioChip>)}
    {styles.map((style) => <StudioChip key={style.id} icon={<Palette size={12} aria-hidden="true" />} onRemove={() => change({ styles: styles.filter((known) => known.id !== style.id) })}>{style.name}</StudioChip>)}
  </div>;
}
