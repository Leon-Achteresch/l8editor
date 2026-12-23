import type { EditorClip, EditorComp } from "../types/sound";

export function soundClips(comp: EditorComp): EditorClip[] {
  return comp.layers.filter((layer) => layer.hasAudio && layer.switches?.audio !== false);
}

export function initialSoundClip(clips: EditorClip[], selected: number[]) {
  return (clips.find((clip) => selected.includes(clip.id)) ?? clips.at(0))?.id ?? 0;
}
