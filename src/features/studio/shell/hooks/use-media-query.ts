import { useCallback, useSyncExternalStore } from "react";
import { useStudioStore } from "../../lib/studio-store";

const NARROW_STUDIO = "(max-width: 1100px)";
const NARROW_WITH_TWO_CHATS = "(max-width: 1330px)";

export function useNarrowQuery() {
  return useStudioStore((state) => state.beside !== null) ? NARROW_WITH_TWO_CHATS : NARROW_STUDIO;
}

export function useMediaQuery(query: string) {
  const subscribe = useCallback((onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
