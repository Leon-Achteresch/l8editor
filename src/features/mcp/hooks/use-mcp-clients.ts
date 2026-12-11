import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { readMcpClients, readMcpServerCommand, registerMcpClient } from "../lib/mcp-clients";

const MCP_CLIENTS_KEY = ["mcp", "clients"] as const;

export function useMcpClients() {
  const queryClient = useQueryClient();
  const clients = useQuery({ queryKey: MCP_CLIENTS_KEY, queryFn: readMcpClients, retry: false });
  const command = useQuery({ queryKey: ["mcp", "command"], queryFn: readMcpServerCommand, staleTime: Infinity, retry: false });
  const mutation = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => registerMcpClient(id, on),
    onSuccess: (next) => queryClient.setQueryData(MCP_CLIENTS_KEY, next),
  });
  return {
    clients: clients.data,
    command: command.data,
    loadError: clients.isError ? errorMessage(clients.error, "Clients nicht lesbar.") : null,
    failure: mutation.isError ? { id: mutation.variables.id, message: errorMessage(mutation.error, "Eintrag nicht geändert.") } : null,
    pendingId: mutation.isPending ? mutation.variables.id : null,
    register: (id: string, on: boolean) => mutation.mutate({ id, on }),
  };
}
