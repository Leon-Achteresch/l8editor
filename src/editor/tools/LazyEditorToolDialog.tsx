import { lazy } from "react";

export const LazyEditorToolDialog = lazy(() => import("./EditorToolDialog").then(({ EditorToolDialog }) => ({ default: EditorToolDialog })));
