import { useQuery } from "@tanstack/react-query";
import { readNetworks } from "../lib/collab-api";

export function useNetworks() {
  return useQuery({ queryKey: ["collab", "networks"], queryFn: readNetworks, staleTime: 0, gcTime: 0 }).data ?? [];
}
