import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { readMcpSettings, saveMcpSettings } from "../lib/mcp-settings";
import type { McpSettings } from "../types/mcp-settings";

const MCP_SETTINGS_KEY = ["mcp", "settings"] as const;

export function useMcpSettings() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: MCP_SETTINGS_KEY, queryFn: readMcpSettings, retry: false });
  const mutation = useMutation({
    mutationFn: saveMcpSettings,
    onMutate: (settings: McpSettings) => { queryClient.setQueryData(MCP_SETTINGS_KEY, settings); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: MCP_SETTINGS_KEY }),
  });
  return {
    settings: query.data,
    isPending: query.isPending,
    loadError: query.isError ? errorMessage(query.error, "MCP-Einstellungen nicht verfügbar.") : null,
    saveError: mutation.isError ? errorMessage(mutation.error, "MCP-Einstellungen nicht gespeichert.") : null,
    saving: mutation.isPending,
    save: mutation.mutate,
  };
}
