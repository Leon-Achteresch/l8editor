import type { PathCoordinate, PathPoint } from "./path-input";

export interface PathPointInputProps {
  name: string;
  point: PathPoint;
  busy: boolean;
  onChange: (axis:0|1,value:PathCoordinate)=>void;
}
