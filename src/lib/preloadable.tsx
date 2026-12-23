import { lazy, useState } from "react";
import type { ComponentType } from "react";

export function preloadable<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let loaded: ComponentType<Props> | undefined;
  const preload = async () => loaded ??= await load();
  const Deferred = lazy(async () => ({ default: await preload() }));
  function Preloadable(props: Props) {
    const [Part] = useState<ComponentType<Props>>(() => loaded ?? Deferred);
    return <Part {...props} />;
  }
  return Object.assign(Preloadable, { preload });
}
