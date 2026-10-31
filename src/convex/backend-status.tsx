import { useConvexConnectionState, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export function BackendStatus() {
  const connection = useConvexConnectionState();
  const health = useQuery(api.health.check, connection.isWebSocketConnected ? {} : "skip");
  const message = !connection.isWebSocketConnected
    ? connection.hasEverConnected ? "Convex: Verbindung unterbrochen. Verbinde automatisch neu …" : "Convex: connecting…"
    : health === undefined ? "Convex: checking backend…" : "Convex: connected";
  return <span role="status">{message}</span>;
}
