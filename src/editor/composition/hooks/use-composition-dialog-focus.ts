import { useRef } from "react";

export function useCompositionDialogFocus() {
  const opener = useRef(document.activeElement);
  return (event: Event) => {
    const previous = opener.current;
    const target = previous instanceof HTMLElement && previous !== document.body && previous.isConnected && !previous.closest('[inert]')
      ? previous : document.querySelector<HTMLButtonElement>(".app-header-search");
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
  };
}
