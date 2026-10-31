import type { ReactNode } from "react";
import type { ConvexReactClient } from "convex/react";

export interface ConvexBackendProviderProps {
  client: ConvexReactClient | null;
  children: ReactNode;
}
