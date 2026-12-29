import { useDebouncedValue } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";
import { defaultDebounceOptions } from "@/lib/pacer";
import { errorMessage } from "@/lib/error-message";
import { editorErrorMessage } from "../../lib/editor-error-message";
import { engineCall } from "../../lib/engine";

const UNREADABLE = "Der Ton konnte nicht ausgewertet werden.";

export function useSoundQuery<T>(command: string, params: Record<string, unknown> | null, read: (value: unknown) => T) {
  const wanted = params ? JSON.stringify(params) : "";
  const [settled] = useDebouncedValue(wanted, defaultDebounceOptions);
  const query = useQuery({
    queryKey: ["engine", command, settled],
    queryFn: async () => read(await engineCall(command, JSON.parse(settled) as Record<string, unknown>)),
    enabled: Boolean(settled),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
    gcTime: 0,
  });
  const ready = Boolean(wanted) && settled === wanted && !query.isFetching;
  return {
    data: ready ? query.data : undefined,
    loading: Boolean(wanted) && !ready,
    error: ready && query.isError ? editorErrorMessage(errorMessage(query.error, UNREADABLE), UNREADABLE).summary : null,
  };
}
