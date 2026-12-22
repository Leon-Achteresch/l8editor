import { useDocumentTheme } from "@/hooks/use-document-theme";
import { useInterfacePreferences } from "@/hooks/use-interface-preferences";
import { Outlet, useMatch } from "@tanstack/react-router";

import { AppShell } from "@/features/shell/app-shell";
import { EditorHost } from "@/editor/shell/EditorHost";
import { EditorVisibilityContext } from "@/editor/lib/editor-visibility-context";

function App() {
  useDocumentTheme();
  useInterfacePreferences();
  const editorVisible = Boolean(useMatch({ from: "/", shouldThrow: false }));

  return (
    <EditorVisibilityContext value={editorVisible}>
      <AppShell>
        <EditorHost />
        <Outlet />
      </AppShell>
    </EditorVisibilityContext>
  );
}

export default App;
