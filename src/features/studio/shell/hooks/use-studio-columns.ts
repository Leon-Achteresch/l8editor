import { useDefaultLayout } from "react-resizable-panels";
import { editorLayoutStorage } from "@/editor/layout/lib/editor-layout-storage";

const LAYOUT_ID = "l8-studio-layout-columns";

export function useStudioColumns(panelIds: string[], id = LAYOUT_ID) {
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({ id, panelIds, storage: editorLayoutStorage, onlySaveAfterUserInteractions: true });
  return { id, defaultLayout, onLayoutChanged };
}
