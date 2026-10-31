import { MotionButton } from "@/components/interaction/MotionButton";
import { Component } from "react";
import type { BackendErrorProps, BackendErrorState } from "./types/backend-error";

export class BackendErrorBoundary extends Component<BackendErrorProps, BackendErrorState> {
  state: BackendErrorState = { failed: false };

  static getDerivedStateFromError(): BackendErrorState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <span role="alert">Convex: backend check failed. <MotionButton type="button" onClick={() => this.setState({ failed: false })}>Retry</MotionButton></span>;
    }
    return this.props.children;
  }
}
