export const LEGAL_NOTICES_EVENT = "l8:legal-notices";

export function openLegalNotices() {
  window.dispatchEvent(new Event(LEGAL_NOTICES_EVENT));
}
