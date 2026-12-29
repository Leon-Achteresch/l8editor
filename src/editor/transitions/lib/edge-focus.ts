export function returnEdgeFocus(event: Event, opener: HTMLElement | null) {
  event.preventDefault();
  const focused = document.activeElement;
  if (!focused || focused === document.body) opener?.focus({ preventScroll: true });
}
