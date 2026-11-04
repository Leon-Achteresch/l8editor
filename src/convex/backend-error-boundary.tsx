import { Button } from "@/components/ui/button";
import { Component } from "react";
import type { BackendErrorProps, BackendErrorState } from "./types/backend-error";

export class BackendErrorBoundary extends Component<BackendErrorProps, BackendErrorState> {
  state: BackendErrorState = { failed: false };

  static getDerivedStateFromError(): BackendErrorState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <span role="alert">Backend-Prüfung fehlgeschlagen. <Button variant="secondary" type="button" onClick={() => this.setState({ failed: false })}>Erneut versuchen</Button></span>;
    }
    return this.props.children;
  }
}
