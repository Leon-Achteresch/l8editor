import { useQuery } from "@tanstack/react-query";
import { readHandedNote } from "../lib/handover-api";

export function useHandedNote(project: string) {
  return useQuery({ queryKey: ["handover-note", project], queryFn: () => readHandedNote(project), networkMode: "always", retry: false, staleTime: 0, refetchOnWindowFocus: false }).data ?? null;
}
