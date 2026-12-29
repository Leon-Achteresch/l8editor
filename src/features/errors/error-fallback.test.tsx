import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { useFeedbackStore } from '@/features/feedback/lib/feedback-store';
import { ErrorFallback } from './error-fallback';
import { AppErrorBoundary } from './app-error-boundary';

it('copies a useful report and confirms success', async () => {
  const user = userEvent.setup();
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  render(<ErrorFallback error={new Error('Preview failed')} onRetry={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Fehler kopieren' }));
  expect(copy).toHaveBeenCalledWith(expect.stringContaining('Preview failed'));
  expect(copy).toHaveBeenCalledWith(expect.stringContaining('Umgebung:'));
  expect(screen.getByRole('button', { name: 'Bericht kopiert' })).toBeTruthy();
});

it('keeps selectable details available when clipboard access fails', async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Denied'));
  render(<ErrorFallback error="Render failed" onRetry={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Fehler kopieren' }));
  expect(screen.getByRole('status').textContent).toContain('manuell');
  await user.click(screen.getByText('Technische Details'));
  expect(screen.getByLabelText('Fehlerbericht').textContent).toContain('Render failed');
});

it('reports failed recovery and permits another attempt', async () => {
  const user = userEvent.setup();
  const retry = vi.fn().mockRejectedValueOnce(new Error('Still broken')).mockResolvedValue(undefined);
  render(<ErrorFallback error={new Error('Failed')} onRetry={retry} />);
  await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
  expect(screen.getByRole('alert').textContent).toContain('fehlgeschlagen');
  await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
  expect(retry).toHaveBeenCalledTimes(2);
});

function BrokenContent() {
  throw new Error('Component crashed');
  return null;
}

it('catches render failures and recovers when content is repaired', async () => {
  const user = userEvent.setup();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const view = render(<AppErrorBoundary><BrokenContent /></AppErrorBoundary>);
    expect(screen.getByRole('heading', { name: 'Hier ging etwas schief.' })).toBeTruthy();
    expect(screen.getByLabelText('Fehlerbericht').textContent).toContain('Component crashed');
    view.rerender(<AppErrorBoundary><p>Recovered</p></AppErrorBoundary>);
    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(screen.getByText('Recovered')).toBeTruthy();
  } finally { log.mockRestore(); }
});

it('opens the chat panel next to the crash screen with the report attached', async () => {
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><ErrorFallback error={new Error('Timeline crashed')} onRetry={vi.fn()} /></QueryClientProvider>);
  await user.click(screen.getByRole('button', { name: 'Problem melden' }));
  expect(useFeedbackStore.getState().request?.error).toContain('Timeline crashed');
  expect(await screen.findByRole('complementary', { name: 'KI-Chat' }, { timeout: 10_000 })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Schließen' }));
  expect(screen.queryByRole('complementary', { name: 'KI-Chat' })).toBeNull();
  useFeedbackStore.setState({ request: null, formId: null, drafts: [] });
});
