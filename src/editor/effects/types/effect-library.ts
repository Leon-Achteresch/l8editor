import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import type { PropertyContext } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";
import type { LibraryStage } from "./effects-panel";
import type { MotionOptions, MotionPreset } from "./motion-preset";

export type LibraryKind = "preset" | "look" | "effect" | "transition";
export type LibraryCollection = "all" | "favorites" | "recent";
export type LibraryLayer = Pick<NonNullable<Snapshot["comp"]>["layers"][number], "id" | "name" | "type" | "audioOnly" | "switches">;

export interface LibraryEntry {
  id: string;
  key: string;
  name: string;
  category: string;
  kind: LibraryKind | "effectValues";
  original?: string;
  keywords?: string;
  error?: string;
  description?: string;
  motion?: MotionPreset;
}

export interface LibraryPreferences {
  favorites: string[];
  recent: string[];
}

interface LibraryItemProps {
  entry: LibraryEntry;
  position: number;
  total: number;
  selected: boolean;
  favorite: boolean;
  onSelect: (key: string) => void;
  onApply: (entry: LibraryEntry) => void;
  onFavorite: (key: string) => void;
  onDragStart: (entry: LibraryEntry, event: PointerEvent<HTMLElement>) => void;
}

export type LibraryRowProps = LibraryItemProps;

export interface LibraryCardProps extends LibraryItemProps {
  misfit: string | null;
}

export interface LibraryResultsProps extends Pick<LibraryItemProps, "onSelect" | "onApply" | "onFavorite" | "onDragStart"> {
  entries: LibraryEntry[];
  grouped: boolean;
  selection: LibraryEntry | null;
  favorites: string[];
  layers: LibraryLayer[];
  resultsId: string;
  list: RefObject<HTMLUListElement | null>;
  onKeyDown: (event: KeyboardEvent<HTMLUListElement>) => void;
}

export interface LibraryDetailProps {
  entry: LibraryEntry;
  destination: string | null;
  misfit: string | null;
  layerCount: number;
  options?: MotionOptions;
  applied: boolean;
  disabled: boolean;
  pending: boolean;
  onApply: () => void;
  onOptions: (change: Partial<MotionOptions>) => void;
}

export interface LibraryFeedbackProps {
  message: string | null;
  error: string | null;
  start: number | null;
  addedAfter: number;
  onPreview?: (time: number) => void;
  onShowProperties?: (addedAfter: number) => void;
}

export interface LibraryFilter {
  search: string;
  category: string;
  collection: LibraryCollection;
}

export interface LibraryApplyContext {
  context: PropertyContext | null;
  stage?: LibraryStage | null;
  onApplied: (key: string) => void;
}

export interface LibraryApplyRequest {
  options?: MotionOptions;
  layers?: number[];
  swap?: boolean;
}

export interface LibraryFeedback {
  target: LibraryTarget;
  addedAfter?: number;
  message: string | null;
  error: string | null;
  live?: LiveMotion;
}

export interface LiveMotion {
  key: string;
  start: number;
}

export interface LibraryTarget {
  key: string | null;
}
