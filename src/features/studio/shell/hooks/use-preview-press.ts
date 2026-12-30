import { useEffect } from "react";
import { rememberPress } from "../lib/preview-keys";

export function usePreviewPress() {
  useEffect(() => {
    window.addEventListener("pointerdown", rememberPress, true);
    return () => window.removeEventListener("pointerdown", rememberPress, true);
  }, []);
}
