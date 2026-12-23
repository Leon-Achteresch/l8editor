import { useMemo } from "react";
import { useCollabStore } from "../lib/collab-store";

export function usePeers() {
  const status = useCollabStore((state) => state.status);
  return useMemo(() => status.phase === "active" ? status.participants.filter((person) => person.id !== status.you && person.connected) : [], [status]);
}
