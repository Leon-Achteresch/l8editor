import { LOCAL_ONLY } from "@/auth/lib/auth-config";
import { ConvexReactClient } from "convex/react";
import { readConvexConfig } from "./config";

export const convexConfig = readConvexConfig(import.meta.env.VITE_CONVEX_URL);
// One WebSocket client per application window, independent of React renders.
export const convexClient = !LOCAL_ONLY && convexConfig.status === "configured"
  ? new ConvexReactClient(convexConfig.url)
  : null;

if (import.meta.hot) {
  import.meta.hot.dispose(() => { void convexClient?.close(); });
}
