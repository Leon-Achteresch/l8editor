import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { engineCall } from "../../lib/engine";
import { readHistory } from "../lib/history-states";
import type { HistoryPopoverProps, HistoryState } from "../types/history";

export function useHistory({ open, revision, execute }: Pick<HistoryPopoverProps, "open" | "revision" | "execute">) {
  const query = useQuery({
    queryKey: ["engine", "history", revision],
    queryFn: async () => readHistory(await engineCall("edit.history.list")),
    enabled: open,
    placeholderData: keepPreviousData,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const jump = async (state: HistoryState) => {
    if (state.current) return;
    if (await execute("edit.history.goto", { id: state.id })) await query.refetch();
  };
  return { lists: query.data, failed: query.isError, reload: () => { void query.refetch(); }, jump: (state: HistoryState) => { void jump(state); } };
}
