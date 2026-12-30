export function focusComposer() {
  const fields = [...document.querySelectorAll<HTMLElement>(".studio-composer textarea")];
  (fields.find((field) => !field.closest("[data-pane=beside]")) ?? fields.at(0))?.focus();
}
