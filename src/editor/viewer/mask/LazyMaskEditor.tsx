import { lazy, Suspense } from "react";
import type { MaskEditorProps } from "./types/mask";

const Editor = lazy(() => import("./MaskEditor").then(({ MaskEditor }) => ({ default: MaskEditor })));

export function LazyMaskEditor(props: MaskEditorProps) {
  return <Suspense fallback={null}><Editor {...props} /></Suspense>;
}
