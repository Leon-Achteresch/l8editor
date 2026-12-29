import { RoundedNumberInput } from "@/components/interaction/RoundedNumberInput";
import type { PathPointInputProps } from "./types/path-point-input";

export function PathPointInput({name,point,busy,onChange}:PathPointInputProps) {
  return <div className="path-point-input">
    <label>X<RoundedNumberInput aria-label={`${name} X`} step="any" readOnly={busy} value={point[0]} onChange={event=>onChange(0,Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber:"")}/></label>
    <label>Y<RoundedNumberInput aria-label={`${name} Y`} step="any" readOnly={busy} value={point[1]} onChange={event=>onChange(1,Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber:"")}/></label>
  </div>;
}
