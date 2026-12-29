import { lazy, Suspense } from "react";
import type { AddonDialogProps } from "./types/addons";

const Dialog = lazy(() => import("./AddonDialog").then(({ AddonDialog }) => ({ default: AddonDialog })));

export function LazyAddonDialog(props: AddonDialogProps) {
  return <Suspense fallback={null}><Dialog {...props} /></Suspense>;
}
