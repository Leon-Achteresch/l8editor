import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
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
