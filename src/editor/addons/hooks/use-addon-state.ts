import { useQuery } from "@tanstack/react-query";
import { addonsQueryOptions, readAddon } from "../lib/addon-catalog";
import type { AddonTarget } from "../types/addon-catalog";

export function useAddonState(target: AddonTarget) {
  const catalog = useQuery(addonsQueryOptions);
  const state = useQuery({
    queryKey: ["engine", "addon", target],
    queryFn: () => readAddon(target),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const addon = catalog.data?.find((entry) => entry.id === (state.data?.id ?? target.id));
  const failure = catalog.error ?? state.error;
  const unknown = Boolean(catalog.data && state.data && !addon);
  return { addon, state: state.data, error: failure?.message ?? (unknown ? "Dieses Add-on gibt es in dieser Version nicht." : null) };
}
