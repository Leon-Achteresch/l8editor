import { Component } from 'react';
import type { ErrorInfo } from 'react';
import { ErrorFallback } from './error-fallback';
import type { AppErrorBoundaryProps, AppErrorBoundaryState } from './types/error-boundary';

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { failure: null };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return { failure: { error } };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ failure: { error, componentStack: info.componentStack ?? undefined } });
  }

  render() {
    if (this.state.failure) {
      return <ErrorFallback {...this.state.failure} onRetry={() => this.setState({ failure: null })} />;
    }
    return this.props.children;
  }
}
