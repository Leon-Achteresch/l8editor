import { Input } from "@/components/ui/input";
import type { PathPointInputProps } from "./types/path-point-input";

export function PathPointInput({name,point,busy,onChange}:PathPointInputProps) {
  return <div className="path-point-input">
    <label>X<Input aria-label={`${name} X`} type="number" step="any" readOnly={busy} value={point[0]} onChange={event=>onChange(0,Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber:"")}/></label>
    <label>Y<Input aria-label={`${name} Y`} type="number" step="any" readOnly={busy} value={point[1]} onChange={event=>onChange(1,Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber:"")}/></label>
  </div>;
}
