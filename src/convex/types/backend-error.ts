import type { ReactNode } from "react";

export interface BackendErrorProps {
  children: ReactNode;
}

export interface BackendErrorState {
  failed: boolean;
}
