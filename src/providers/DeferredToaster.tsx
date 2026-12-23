import { Suspense, useEffect, useState } from "react";
import { useAfterStart } from "@/hooks/use-after-start";
import { preloadable } from "@/lib/preloadable";
import { watchWaitingToasts } from "@/lib/toast";

const LazyToaster = preloadable(async () => (await import("./ConnectedToaster")).ConnectedToaster);

export function DeferredToaster() {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => watchWaitingToasts(() => setWaiting(true)), []);
  const needed = useAfterStart(true, waiting);
  return needed && <Suspense fallback={null}><LazyToaster /></Suspense>;
}
