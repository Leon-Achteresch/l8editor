import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export function BackendHeartbeat() {
  useQuery(api.health.check, {});
  return null;
}
