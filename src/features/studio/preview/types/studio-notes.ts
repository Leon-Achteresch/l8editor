import type { PreviewClock } from "@/editor/playback/types/preview";
import type { StudioNote } from "../../types/studio-context";

export interface NoteRange {
  from: number;
  to: number | null;
}

export interface EditedNote {
  chat: string;
  note: StudioNote;
  known: boolean;
}

export interface NoteEditor {
  edited: EditedNote | null;
  start: (range: NoteRange) => void;
  open: (note: StudioNote) => void;
  change: (patch: Partial<StudioNote>) => void;
  finish: () => void;
  cancel: () => void;
  remove: () => void;
}

export interface NoteScale {
  duration: number;
  frameRate: number;
}

export interface NoteEditorOptions extends NoteScale {
  comp: number;
  onSeek: (time: number) => void;
}

export interface NoteGestureOptions extends NoteScale {
  disabled: boolean;
  onPick: (range: NoteRange) => void;
}

export interface StudioNoteBarProps extends NoteScale {
  editor: NoteEditor;
  notes: StudioNote[];
  numbers: ReadonlyMap<string, number>;
  clock?: PreviewClock;
  time: number;
  disabled: boolean;
}

export interface StudioNoteMarkerProps extends NoteScale {
  note: StudioNote;
  number: number;
  open: boolean;
  onOpen: () => void;
  onMove: (range: NoteRange) => void;
}

export interface StudioNotePlayheadProps {
  clock?: PreviewClock;
  time: number;
  duration: number;
}

export interface StudioNoteFormProps {
  editor: NoteEditor;
  edited: EditedNote;
}

export interface StudioNotePinsProps extends NoteScale {
  stage: Element | null;
  notes: StudioNote[];
  numbers: ReadonlyMap<string, number>;
  edited: EditedNote | null;
  clock?: PreviewClock;
  time: number;
  width: number;
  height: number;
}
