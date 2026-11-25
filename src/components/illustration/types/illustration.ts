import type { ILLUSTRATION_SOURCES } from "../lib/illustration-sources";

export type IllustrationName = keyof typeof ILLUSTRATION_SOURCES;

export interface IllustrationProps {
  name: IllustrationName;
  size: number;
  className?: string;
}
