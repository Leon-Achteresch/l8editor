export function focusIsLost() {
  return document.activeElement === null || document.activeElement === document.body;
}
