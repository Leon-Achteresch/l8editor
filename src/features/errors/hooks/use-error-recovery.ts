import { useEffect, useMemo, useState } from 'react';
import { startReport } from '@/features/feedback/lib/start-report';
import { recordError } from '../lib/error-log';
import { createErrorReport, describeError } from '../lib/error-report';
import type { ErrorFallbackProps } from '../types/error-boundary';

export function useErrorRecovery({ error, componentStack, onRetry }: ErrorFallbackProps) {
  const report = useMemo(() => createErrorReport(error, componentStack), [error, componentStack]);
  useEffect(() => { recordError(error); }, [error]);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [retrying, setRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  async function retry() {
    setRetrying(true);
    setRetryFailed(false);
    try {
      await onRetry();
    } catch {
      setRetryFailed(true);
    } finally {
      setRetrying(false);
    }
  }

  return { report, startProblemReport: () => startReport({ error: [describeError(error), componentStack?.trim()].filter(Boolean).join('\n') }), copyState, copy, retry, retrying, retryFailed };
}
