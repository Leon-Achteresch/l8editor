import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { toast } from "@/lib/toast";
import { errorMessage } from "@/lib/error-message";
import { clearCaches, loadStorageInfo, STORAGE_INFO_KEY } from "../lib/storage-info";

const REFRESH_MS = 5_000;

export function useStorageInfo() {
  const client = useQueryClient();
  const info = useQuery({ queryKey: STORAGE_INFO_KEY, queryFn: loadStorageInfo, enabled: isTauri(), retry: false, refetchInterval: REFRESH_MS });
  const clear = useMutation({
    mutationFn: clearCaches,
    onSuccess: (next) => { client.setQueryData(STORAGE_INFO_KEY, next); toast.success("Cache geleert."); },
    onError: (cause) => { toast.error(errorMessage(cause, "Cache konnte nicht geleert werden.")); },
  });
  return { info: info.data, clearing: clear.isPending, clear: () => clear.mutate() };
}
