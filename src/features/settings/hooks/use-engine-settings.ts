import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { toast } from "@/lib/toast";
import { engineCall } from "@/editor/lib/engine";
import { errorMessage } from "@/lib/error-message";
import { ENGINE_SETTINGS_KEY, loadEngineSettings, withEngineValues } from "../lib/engine-settings";
import type { EngineSettings, EngineSettingValues } from "../types/engine-settings";

export function useEngineSettings() {
  const client = useQueryClient();
  const desktop = isTauri();
  const query = useQuery({ queryKey: ENGINE_SETTINGS_KEY, queryFn: loadEngineSettings, enabled: desktop, retry: false, staleTime: 0 });
  const change = useMutation({
    mutationFn: (values: EngineSettingValues) => engineCall("prefs.set", { values }),
    scope: { id: "engine-settings" },
    onMutate: async (values) => {
      await client.cancelQueries({ queryKey: ENGINE_SETTINGS_KEY });
      client.setQueryData<EngineSettings>(ENGINE_SETTINGS_KEY, (current) => current && withEngineValues(current, values));
    },
    onError: (cause) => { toast.error(errorMessage(cause, "Einstellung konnte nicht gespeichert werden.")); },
    onSettled: () => client.invalidateQueries({ queryKey: ["engine"] }),
  });
  return { desktop, settings: query.data, error: query.error, retry: query.refetch, change: change.mutate, saveAll: change.mutateAsync };
}
