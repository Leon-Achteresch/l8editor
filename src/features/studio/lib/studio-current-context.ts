import type { StudioContext, StudioLayerMention, StudioMedia, StudioNote } from "../types/studio-context";
import type { StudioComposition, StudioCompositions } from "../types/studio-engine";
import { readComposition, readMedia, readOpenProject } from "./studio-engine";

const MEDIA_GONE = "Dieses Medium gibt es im Projekt nicht mehr oder es heißt jetzt anders. Such es nach dem Namen oder frag nach.";
const LAYER_GONE = "Diese Ebene gibt es nicht mehr.";
const COMP_GONE = "Diese Komposition gibt es nicht mehr. Ordne die Stelle nach dem Inhalt zu oder frag nach.";
const AFTER_END = "Der Zeitpunkt liegt inzwischen hinter dem Ende der Komposition.";

function noteNow(note: StudioNote, comps: StudioCompositions): StudioNote {
  const comp = comps.get(note.comp);
  if (!comp) return { ...note, hint: COMP_GONE };
  return note.from > comp.duration ? { ...note, hint: AFTER_END } : note;
}

function layerNow(mention: StudioLayerMention, comps: StudioCompositions): StudioLayerMention {
  const layer = comps.get(mention.comp)?.layers.find((candidate) => candidate.id === mention.layer);
  return layer ? { ...mention, name: layer.name } : { ...mention, hint: LAYER_GONE };
}

export async function currentContext(context: StudioContext): Promise<StudioContext> {
  const { media, notes, layers, styles } = context;
  if (!media.length && !notes.length && !layers.length) return context;
  const { items } = await readOpenProject();
  const wanted = new Set([...notes, ...layers].map((mention) => mention.comp));
  const comps = new Map<number, StudioComposition>();
  for (const { id, type } of items) if (type === "Composition" && wanted.has(id)) comps.set(id, await readComposition(id));
  const mediaNow: StudioMedia[] = [];
  for (const known of media) {
    const item = items.find((candidate) => candidate.id === known.item && candidate.name === known.name);
    mediaNow.push(item ? await readMedia(item) : { ...known, hint: MEDIA_GONE });
  }
  return { styles, media: mediaNow, notes: notes.map((note) => noteNow(note, comps)), layers: layers.map((layer) => layerNow(layer, comps)) };
}
