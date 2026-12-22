import { useUiStore } from "@/stores/ui-store";

export function useDensity() {
  return useUiStore((state) => state.density);
}
