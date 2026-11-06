import { useLayoutEffect } from "react";
import { startWorkspaceSync } from "../lib/workspace-sync";

export function useWorkspaceSync(owner: string | null | undefined) {
  useLayoutEffect(() => owner ? startWorkspaceSync(owner) : undefined, [owner]);
}
