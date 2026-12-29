import { useCollabStore } from "../lib/collab-store";

export function usePeerMark(layer: number) {
  return useCollabStore((state) => state.marks[layer]);
}
