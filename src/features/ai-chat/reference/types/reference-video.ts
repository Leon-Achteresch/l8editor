export interface ReferenceSheet {
  mediaType: string;
  data: string;
  width: number;
  height: number;
  times: number[];
  caption: string;
}

export interface ReferenceVideo {
  name: string;
  width: number;
  height: number;
  duration: number;
  start: number;
  end: number;
  still: boolean;
  profile: string;
  sheet: ReferenceSheet;
  detailedSheet: ReferenceSheet;
}

export interface ReferenceRange {
  start: number;
  end: number;
}

export type Closeness = "free" | "style" | "exact";

export interface ReferenceWish {
  closeness: Closeness;
  variants: number;
  images: boolean;
}

export interface ReferenceRead {
  id: string;
  path: string;
  name: string;
  progress: number;
}

export interface ReferenceState {
  path: string | null;
  video: ReferenceVideo | null;
  range: ReferenceRange | null;
  reading: ReferenceRead | null;
  error: string | null;
}
