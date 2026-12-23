import { Suspense } from "react";
import { isRunning, useCollabStore } from "./lib/collab-store";
import type { WhileCollaboratingProps } from "./types/view";

export function WhileCollaborating({ children }: WhileCollaboratingProps) {
  return useCollabStore(isRunning) ? <Suspense fallback={null}>{children}</Suspense> : null;
}
