import { ConvexProvider } from "convex/react";
import { BackendErrorBoundary } from "@/convex/backend-error-boundary";
import { CanvaBrowser } from "./CanvaBrowser";
import { useCanvaConnection } from "./hooks/use-canva-connection";
import type { CanvaBrowserProps } from "./types/canva";

export function CanvaBackend(props: CanvaBrowserProps) {
  const { client, configured } = useCanvaConnection();
  if (!configured) return <p>Canva-Verbindung ist noch nicht konfiguriert.</p>;
  if (!client) return <p role="status">Verbindung wird geladen …</p>;
  return <ConvexProvider client={client}><BackendErrorBoundary><CanvaBrowser {...props} /></BackendErrorBoundary></ConvexProvider>;
}
