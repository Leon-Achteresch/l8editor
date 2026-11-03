import type { ReactNode } from "react";
import type { AuthGateStatus } from "./auth-gate-status";

export interface AccountConnectionControlProps {
  status: Extract<AuthGateStatus, "ready" | "reconnecting" | "disconnected">;
  children: ReactNode;
}
