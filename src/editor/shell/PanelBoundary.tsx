import { Component } from "react";
import { Button } from "@/components/ui/button";
import type { PanelBoundaryProps, PanelBoundaryState } from "./types/panel-boundary";

export class PanelBoundary extends Component<PanelBoundaryProps, PanelBoundaryState> {
  state: PanelBoundaryState = { failed: false };

  static getDerivedStateFromError(): PanelBoundaryState {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="editor-panel-failure" role="alert" aria-label={this.props.name}>
      <strong>{this.props.name} konnte nicht angezeigt werden.</strong>
      <Button size="sm" variant="secondary" onClick={() => this.setState({ failed: false })}>Erneut versuchen</Button>
    </section>;
  }
}
