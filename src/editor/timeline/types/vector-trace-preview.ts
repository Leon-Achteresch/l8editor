export type VectorTracePoint = [number, number];

export interface VectorTracePath {
  vertices: VectorTracePoint[];
  in_tangents: VectorTracePoint[];
  out_tangents: VectorTracePoint[];
  closed: boolean;
}

export interface VectorTracePreview {
  paths: VectorTracePath[];
  width: number;
  height: number;
  count: number;
}
