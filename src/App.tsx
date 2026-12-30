import { useDocumentTheme } from "@/hooks/use-document-theme";
import { useInterfacePreferences } from "@/hooks/use-interface-preferences";
import { Outlet } from "@tanstack/react-router";

import { AppShell } from "@/features/shell/app-shell";
import { EditorHost } from "@/editor/shell/EditorHost";
import { EditorVisibilityContext } from "@/editor/lib/editor-visibility-context";
import { useWorkspaceRoute } from "@/features/studio/shell/hooks/use-workspace-route";
import { WorkspaceViewContext } from "@/features/studio/shell/lib/workspace-view-context";

function App() {
  useDocumentTheme();
  useInterfacePreferences();
  const { view, visible } = useWorkspaceRoute();

  return (
    <WorkspaceViewContext value={view}><EditorVisibilityContext value={visible}>
      <AppShell>
        <EditorHost />
        <Outlet />
      </AppShell>
    </EditorVisibilityContext></WorkspaceViewContext>
  );
}

export default App;
