import { useEffect, useState } from "react";
import { OPEN_GLOSSARY_EVENT } from "../lib/open-glossary-event";

export function useEarlyGlossaryRequest(listening: boolean) {
  const [requested, setRequested] = useState(false);
  useEffect(() => {
    if (!listening) return;
    const request = () => setRequested(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "F1" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      request();
    };
    window.addEventListener(OPEN_GLOSSARY_EVENT, request);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_GLOSSARY_EVENT, request);
      window.removeEventListener("keydown", onKey);
    };
  }, [listening]);
  return requested;
}
