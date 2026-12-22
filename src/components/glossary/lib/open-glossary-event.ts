import type { GlossaryId } from "../types/glossary";

export const OPEN_GLOSSARY_EVENT = "l8:open-glossary";

export function openGlossary(id?: GlossaryId) {
  window.dispatchEvent(new CustomEvent(OPEN_GLOSSARY_EVENT, { detail: id }));
}
