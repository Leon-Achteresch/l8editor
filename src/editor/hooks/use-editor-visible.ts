import { useContext } from "react";
import { EditorVisibilityContext } from "../lib/editor-visibility-context";

export function useEditorVisible() {
  return useContext(EditorVisibilityContext);
}
