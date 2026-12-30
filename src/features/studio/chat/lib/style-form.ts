import type { StudioStyle } from "../../types/studio-style";
import type { StyleForm } from "../types/studio-styles";

export function styleForm(style: StudioStyle | null): StyleForm {
  return { style, name: style?.name ?? "", description: style?.description ?? "", instructions: style?.instructions ?? "" };
}

export function formChanged({ style, name, description, instructions }: StyleForm) {
  const before = styleForm(style);
  return name !== before.name || description !== before.description || instructions !== before.instructions;
}
