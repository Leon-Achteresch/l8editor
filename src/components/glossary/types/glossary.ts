import type glossary from "../lib/glossary.json";

export type GlossaryId = keyof typeof glossary;

export interface GlossaryEntry {
  group: string;
  term: string;
  english: string;
  text: string;
  canva?: string;
  related: string[];
  keywords: string[];
}

export interface GlossaryTermProps {
  id?: GlossaryId | null;
  side?: "top" | "right" | "left";
  children: string;
}

export interface GlossaryNoteProps {
  id: GlossaryId;
  heading?: boolean;
}

export interface GlossaryPaletteProps {
  startOpen?: boolean;
}

export interface GlossaryDemoProps {
  id: GlossaryId;
}

export interface GlossaryDetailProps {
  id: GlossaryId;
  onOpen: (id: GlossaryId) => void;
}
