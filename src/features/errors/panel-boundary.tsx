import { Component } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PanelBoundaryProps, PanelBoundaryState } from './types/error-boundary';
import './panel-boundary.css';

export class PanelBoundary extends Component<PanelBoundaryProps, PanelBoundaryState> {
  state: PanelBoundaryState = { failed: false };

  static getDerivedStateFromError(): PanelBoundaryState {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.hidden) return null;
    return (
      <section className={`${this.props.className ?? 'studio-panel'} panel-failure`} role="alert" aria-label={this.props.name}>
        <TriangleAlert aria-hidden="true" className="panel-failure-icon" />
        <p>{this.props.name} konnte nicht angezeigt werden.</p>
        <Button size="sm" variant="secondary" onClick={() => this.setState({ failed: false })}><RotateCcw aria-hidden="true" />Erneut versuchen</Button>
      </section>
    );
  }
}
