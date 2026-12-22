import { useQuery } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { BACKUPS_KEY, loadBackups } from "../lib/backups";

export function useBackups() {
  return useQuery({ queryKey: BACKUPS_KEY, queryFn: loadBackups, enabled: isTauri(), retry: false, staleTime: 0 });
}
