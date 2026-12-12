import { useQuery } from "@tanstack/react-query";
import { loadMissingMedia } from "../lib/relink-missing";

export function useMissingMedia(generation: number) {
  const query = useQuery({ queryKey: ["engine", "footage-missing", generation], queryFn: loadMissingMedia, retry: false });
  return { missing: query.data ?? [], refresh: () => void query.refetch() };
}
