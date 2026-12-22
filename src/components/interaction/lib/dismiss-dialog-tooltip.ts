// A passive hint on a focused dialog action should not consume its close key.
export function dismissDialogTooltip(event: KeyboardEvent): void {
  if (!(event.target instanceof Element)) return;
  const trigger = event.target.closest("[aria-describedby]:not(.glossary-term)");
  const descriptions = trigger?.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
  if (!descriptions.some((id) => document.getElementById(id)?.getAttribute("role") === "tooltip")) return;
  const dialog = trigger?.closest('[role="dialog"]');
  if (!dialog || document.querySelector('[role="menu"],[role="listbox"],[data-slot="popover-content"][data-state="open"]')) return;
  const close = dialog.querySelector<HTMLButtonElement>('button[data-slot="dialog-close"]');
  if (close && !close.matches(':disabled') && !close.closest('[hidden],[inert]')) close.click();
}
