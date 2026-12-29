import type { StudioDraft } from "../../types/studio-draft";
import type { StudioStyle } from "../../types/studio-style";

export function withStyle({ styles }: StudioDraft, { id, name, instructions }: StudioStyle): Partial<StudioDraft> {
  return { styles: [...styles.filter((style) => style.id !== id), { id, name, instructions }] };
}

export function toggledStyle(draft: StudioDraft, style: StudioStyle): Partial<StudioDraft> {
  return draft.styles.some((known) => known.id === style.id) ? { styles: draft.styles.filter((known) => known.id !== style.id) } : withStyle(draft, style);
}
