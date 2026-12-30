export function typeOver(field: HTMLTextAreaElement, text: string, end: number) {
  field.focus();
  field.setSelectionRange(0, end);
  return typeof document.execCommand === "function" && document.execCommand("insertText", false, text);
}
