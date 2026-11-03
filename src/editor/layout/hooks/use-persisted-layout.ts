import { useDefaultLayout } from "react-resizable-panels";
import { editorLayoutStorage } from "../lib/editor-layout-storage";

export function usePersistedLayout(id: string) {
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id,
    storage: editorLayoutStorage,
    onlySaveAfterUserInteractions: true,
  });
  return { id, defaultLayout, onLayoutChanged };
}
