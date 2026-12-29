import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { OptionSelectProps } from "./types/motion-preset";

export function OptionSelect<T extends string>({ label, value, labels, choices, onChange }: OptionSelectProps<T>) {
  return <div className="motion-option"><span aria-hidden="true">{label}</span>
    <StudioSelect aria-label={label} value={value} options={choices.map((choice) => ({ value: choice, label: labels[choice] }))}
      onValueChange={(next) => { const choice = choices.find((item) => item === next); if (choice) onChange(choice); }} />
  </div>;
}
