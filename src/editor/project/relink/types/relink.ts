import type { ExecuteCommand } from "../../../inspector/types/properties";

export interface MissingMedia {
  item: number;
  name: string;
  path: string;
}

export type RelinkResult = { status: "matched"; path: string } | { status: "ambiguous" | "notFound" };

export type RelinkSearch = Record<number, RelinkResult>;

export type RelinkLinks = Record<number, string>;

export interface RelinkMissingMediaProps {
  missing: MissingMedia[];
  execute: ExecuteCommand;
  onRelinked: () => void;
}

export interface RelinkMissingEntryProps {
  media: MissingMedia;
  link: string | undefined;
  result: RelinkResult | undefined;
  disabled: boolean;
  onChoose: () => void;
}
