import type { PropertyContext, PropertyGroup } from "../../inspector/types/properties";

export type LibraryKind = "effect" | "preset" | "transition";
export type LibraryCollection = "all" | "favorites" | "recent";

export interface LibraryEntry {
  id: string;
  key: string;
  name: string;
  category: string;
  kind: LibraryKind | "effectValues";
  error?: string;
  description?: string;
}

export interface LibraryPreferences {
  favorites: string[];
  recent: string[];
}

export interface LibraryRowProps {
  entry: LibraryEntry;
  selected: boolean;
  favorite: boolean;
  disabled: boolean;
  onSelect: (key: string) => void;
  onApply: (entry: LibraryEntry) => void;
  onFavorite: (key: string) => void;
}

export interface LibraryDetailProps {
  entry: LibraryEntry;
  context: PropertyContext | null;
  pending: boolean;
  onApply: () => void;
}

export interface LibraryFilter {
  search: string;
  category: string;
  collection: LibraryCollection;
}

export interface LibraryApplyContext {
  context: PropertyContext | null;
  tree: PropertyGroup | null;
  onApplied: (key: string) => void;
}

export interface LibraryFeedback {
  target: LibraryTarget;
  message: string | null;
  error: string | null;
}

export interface LibraryTarget {
  key: string | null;
}
