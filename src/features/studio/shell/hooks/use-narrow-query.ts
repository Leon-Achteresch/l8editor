import { useStudioStore } from "../../lib/studio-store";
import { NARROW_STUDIO } from "./use-media-query";

const NARROW_WITH_TWO_CHATS = "(max-width: 1330px)";

export function useNarrowQuery() {
  return useStudioStore((state) => state.beside !== null) ? NARROW_WITH_TWO_CHATS : NARROW_STUDIO;
}
