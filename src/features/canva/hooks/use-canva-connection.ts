import { useEffect, useState } from "react";
import { ConvexReactClient } from "convex/react";
import { convexConfig } from "@/convex/lib/client";

export function useCanvaConnection() {
  const [client, setClient] = useState<ConvexReactClient | null>(null);
  useEffect(() => {
    if (convexConfig.status !== "configured") return;
    const connection = new ConvexReactClient(convexConfig.url);
    setClient(connection);
    return () => { void connection.close(); };
  }, []);
  return { client, configured: convexConfig.status === "configured" };
}
