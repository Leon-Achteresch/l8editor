export function focusCompositionSettings() {
  requestAnimationFrame(() => {
    const input = document.querySelector<HTMLInputElement>('.composition-settings-form input[aria-label="Kompositionsname"]');
    input?.scrollIntoView({ block: "nearest", behavior: "instant" });
    input?.focus({ preventScroll: true });
    input?.select();
  });
}
