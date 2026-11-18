import { LOCAL_ONLY } from "@/auth/lib/auth-config";
import { BackendErrorBoundary } from "./backend-error-boundary";
import { convexConfig } from "./lib/client";
import { BackendStatus } from "./backend-status";

export function BackendIndicator() {
  if (LOCAL_ONLY) return null;
  if (convexConfig.status === "invalid") {
    return <span role="alert">Convex: invalid VITE_CONVEX_URL. Configure an HTTP(S) deployment URL.</span>;
  }
  if (convexConfig.status === "missing") {
    return <span role="status">Convex: not configured. Backend connection required.</span>;
  }
  return <BackendErrorBoundary><BackendStatus /></BackendErrorBoundary>;
}
