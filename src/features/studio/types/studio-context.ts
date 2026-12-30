export interface StudioMedia {
  item: number;
  name: string;
  kind: "video" | "image" | "audio" | "other";
  seconds: number | null;
  width: number | null;
  height: number | null;
  audio: boolean;
  hint?: string;
}

export interface StudioNote {
  id: string;
  comp: number;
  from: number;
  to: number | null;
  x: number | null;
  y: number | null;
  text: string;
  hint?: string;
}

export interface StudioStyleMention {
  id: string;
  name: string;
  instructions: string;
}

export interface StudioLayerMention {
  comp: number;
  layer: number;
  name: string;
  hint?: string;
}

export interface StudioSkillMention {
  name: string;
  description: string;
}

export interface StudioFont {
  family: string;
  weights: number[];
  italic: boolean;
}

export interface StudioContext {
  media: StudioMedia[];
  notes: StudioNote[];
  styles: StudioStyleMention[];
  layers: StudioLayerMention[];
  skills: StudioSkillMention[];
  fonts: StudioFont[];
}
