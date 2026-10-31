import { useEffect } from "react";

export function useWebviewInteractions() {
  useEffect(() => {
    const preventContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };
    const copySelection = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        !event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "c"
      ) {
        return;
      }

      // Use the focused control's native selection, including rich text. This
      // also supports Ctrl+C on macOS, where the native shortcut is Cmd+C.
      if (document.execCommand("copy")) {
        event.preventDefault();
      }
    };

    document.addEventListener("contextmenu", preventContextMenu);
    document.addEventListener("keydown", copySelection);
    return () => {
      document.removeEventListener("contextmenu", preventContextMenu);
      document.removeEventListener("keydown", copySelection);
    };
  }, []);
}
