import { BookOpenText, Layers, MessageSquareText, Palette, Type } from "lucide-react";
import { fileName } from "@/lib/file-name";
import { isFontFile } from "../lib/studio-fonts";
import { fileKind, mediaIcon } from "./lib/media-icon";
import { noteChip } from "./lib/note-label";
import { StudioChip } from "./StudioChip";
import type { StudioContextChipsProps } from "./types/studio-chat-props";

export function StudioContextChips({ context, files = [] }: StudioContextChipsProps) {
  const { media, notes, styles, layers, skills, fonts } = context;
  if (![media, notes, styles, layers, skills, fonts, files].some((list) => list.length > 0)) return null;
  return <div className="studio-chips">
    {files.map((path) => <StudioChip key={path} icon={isFontFile(path) ? <Type size={12} aria-hidden="true" /> : mediaIcon(fileKind(path))} detail={path}>{fileName(path)}</StudioChip>)}
    {media.map((item) => <StudioChip key={`media-${item.item}`} icon={mediaIcon(item.kind)}>{item.name}</StudioChip>)}
    {notes.map((note) => <StudioChip key={note.id} icon={<MessageSquareText size={12} aria-hidden="true" />}>{noteChip(note)}</StudioChip>)}
    {layers.map((layer) => <StudioChip key={`${layer.comp}-${layer.layer}`} icon={<Layers size={12} aria-hidden="true" />}>{layer.name}</StudioChip>)}
    {styles.map((style) => <StudioChip key={style.id} icon={<Palette size={12} aria-hidden="true" />}>{style.name}</StudioChip>)}
    {skills.map((skill) => <StudioChip key={skill.name} icon={<BookOpenText size={12} aria-hidden="true" />} detail={skill.description}>{skill.name}</StudioChip>)}
    {fonts.map((font) => <StudioChip key={font.family} icon={<Type size={12} aria-hidden="true" />}>{font.family}</StudioChip>)}
  </div>;
}
