import type { ReactNode } from 'react';

export interface ErrorFallbackProps {
  error: unknown;
  onRetry: () => void | Promise<void>;
  componentStack?: string;
}

export interface AppErrorBoundaryProps {
  children: ReactNode;
}

export interface AppErrorBoundaryState {
  failure: { error: unknown; componentStack?: string } | null;
}

export interface PanelBoundaryProps {
  name: string;
  children: ReactNode;
  className?: string;
  hidden?: boolean;
  report?: "ai" | "form" | "none";
}

export interface PanelBoundaryState {
  failure: { error: unknown } | null;
}
