import { useDefaultLayout } from "react-resizable-panels";
import { editorLayoutStorage } from "@/editor/layout/lib/editor-layout-storage";

const LAYOUT_ID = "l8-studio-layout-columns";

export function useStudioColumns(panelIds: string[]) {
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({ id: LAYOUT_ID, panelIds, storage: editorLayoutStorage, onlySaveAfterUserInteractions: true });
  return { id: LAYOUT_ID, defaultLayout, onLayoutChanged };
}
