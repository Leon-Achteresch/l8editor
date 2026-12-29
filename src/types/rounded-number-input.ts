import type { ComponentProps } from "react";

export interface RoundedNumberInputProps extends Omit<ComponentProps<"input">, "type" | "value"> {
  value: number | "";
}
