import type { KeyboardEvent, MouseEvent, SyntheticEvent } from "react";

function discard(event: SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function repeatedInputGuard(isRunning: () => boolean) {
  return {
    onClickCapture: (event: MouseEvent) => { if (event.detail > 1 && isRunning()) discard(event); },
    onKeyDownCapture: (event: KeyboardEvent) => {
      if (event.repeat && isRunning() && !(event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable="true"]'))) discard(event);
    },
  };
}
