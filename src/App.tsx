import { useDocumentTheme } from "@/hooks/use-document-theme";
import { Outlet } from "@tanstack/react-router";

import { AppShell } from "@/features/shell/app-shell";

function App() {
  useDocumentTheme();

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export default App;
