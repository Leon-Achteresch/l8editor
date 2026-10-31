import { ConvexProvider } from "convex/react";
import type { ConvexBackendProviderProps } from "./types/convex-provider";

export function ConvexBackendProvider({ client, children }: ConvexBackendProviderProps) {
  if (!client) return children;
  return <ConvexProvider client={client}>{children}</ConvexProvider>;
}
