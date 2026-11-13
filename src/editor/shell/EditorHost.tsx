import { useContext, useState } from "react";
import { ProjectMenuRegistrationContext } from "@/features/shell/lib/project-menu-context";
import { useEditorVisible } from "../hooks/use-editor-visible";
import { Editor } from "../Editor";

export function EditorHost() {
  const visible = useEditorVisible();
  const registerProjectActions = useContext(ProjectMenuRegistrationContext);
  const [visited, setVisited] = useState(visible);
  if (visible && !visited) setVisited(true);
  if (!visited) return null;
  return <div className="editor-host" inert={!visible}>
    <ProjectMenuRegistrationContext value={visible ? registerProjectActions : null}>
      <Editor />
    </ProjectMenuRegistrationContext>
  </div>;
}
