import { lazy, Suspense, useState } from "react";
import type { AddonsPanelProps } from "./types/addons";

const Panel = lazy(() => import("./AddonsPanel").then(({ AddonsPanel }) => ({ default: AddonsPanel })));

export function LazyAddonsPanel(props: AddonsPanelProps) {
  const [visited, setVisited] = useState(props.active);
  if (props.active && !visited) setVisited(true);
  return visited ? <Suspense fallback={<p role="status" className="studio-note">Add-ons werden geladen …</p>}><Panel {...props} /></Suspense> : null;
}
