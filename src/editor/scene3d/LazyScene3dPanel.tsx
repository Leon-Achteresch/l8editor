import { lazy, Suspense } from "react";
import type { Scene3dPanelProps } from "./types/scene3d";

const Panel = lazy(() => import("./Scene3dPanel").then((module) => ({ default: module.Scene3dPanel })));

export function LazyScene3dPanel(props: Scene3dPanelProps) {
  return <Suspense fallback={<p role="status" className="studio-note">3D wird geladen …</p>}><Panel {...props} /></Suspense>;
}
