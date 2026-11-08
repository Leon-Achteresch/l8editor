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
