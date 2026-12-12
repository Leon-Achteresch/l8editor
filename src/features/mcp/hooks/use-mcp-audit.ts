import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { clearMcpAudit, readMcpAudit } from "../lib/mcp-audit";

const MCP_AUDIT_KEY = ["mcp", "audit"] as const;
const AUDIT_REFRESH_MS = 4000;

export function useMcpAudit() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: MCP_AUDIT_KEY, queryFn: readMcpAudit, refetchInterval: AUDIT_REFRESH_MS, retry: false });
  const mutation = useMutation({
    mutationFn: clearMcpAudit,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: MCP_AUDIT_KEY });
      queryClient.setQueryData(MCP_AUDIT_KEY, []);
    },
  });
  return {
    entries: query.data,
    loadError: query.isError ? errorMessage(query.error, "Protokoll nicht lesbar.") : null,
    clearError: mutation.isError ? errorMessage(mutation.error, "Protokoll nicht geleert.") : null,
    clearing: mutation.isPending,
    clear: () => mutation.mutate(),
  };
}
