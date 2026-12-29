import { Component } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportProblemButton } from '@/features/feedback/ReportProblemButton';
import { recordError } from './lib/error-log';
import { describeError } from './lib/error-report';
import type { PanelBoundaryProps, PanelBoundaryState } from './types/error-boundary';
import './panel-boundary.css';

export class PanelBoundary extends Component<PanelBoundaryProps, PanelBoundaryState> {
  state: PanelBoundaryState = { failure: null };

  static getDerivedStateFromError(error: unknown): PanelBoundaryState {
    return { failure: { error } };
  }

  componentDidCatch(error: unknown) {
    recordError(error);
  }

  render() {
    const { name, report = 'ai' } = this.props;
    if (!this.state.failure) return this.props.children;
    if (this.props.hidden) return null;
    return (
      <section className={`${this.props.className ?? 'studio-panel'} panel-failure`} role="alert" aria-label={name}>
        <TriangleAlert aria-hidden="true" className="panel-failure-icon" />
        <p>{name} konnte nicht angezeigt werden.</p>
        <Button size="sm" variant="secondary" onClick={() => this.setState({ failure: null })}><RotateCcw aria-hidden="true" />Erneut versuchen</Button>
        {report !== 'none' && <ReportProblemButton error={describeError(this.state.failure.error)} withoutAi={report === 'form'} />}
      </section>
    );
  }
}
