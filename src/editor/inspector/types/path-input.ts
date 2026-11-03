import type { Dispatch, SetStateAction } from "react";

export type PathCoordinate = number | "";
export type PathPoint = [PathCoordinate, PathCoordinate];
export type PathPointKind = "vertices" | "in_tangents" | "out_tangents";

export interface PathDraft extends Record<string, unknown> {
  vertices: PathPoint[];
  in_tangents: PathPoint[];
  out_tangents: PathPoint[];
  closed: boolean;
}

export interface PathInputProps {
  name: string;
  draft: string;
  busy: boolean;
  onChange: Dispatch<SetStateAction<string>>;
}
