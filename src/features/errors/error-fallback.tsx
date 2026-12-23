import { Check, Copy, MessageSquareWarning, RotateCcw, TriangleAlert } from 'lucide-react';
import { ChatDock } from '@/features/shell/chat-dock';
import { Button } from '@/components/ui/button';
import { useErrorRecovery } from './hooks/use-error-recovery';
import { useChatPanelStore } from '@/stores/chat-panel-store';
import type { ErrorFallbackProps } from './types/error-boundary';

export function ErrorFallback(props: ErrorFallbackProps) {
  const chatOpen = useChatPanelStore((state) => state.open);
  const setChatOpen = useChatPanelStore((state) => state.setOpen);
  const { report, startProblemReport, copyState, copy, retry, retrying, retryFailed } = useErrorRecovery(props);

  return (
    <div className="flex min-h-dvh items-start bg-background pt-1.5 text-foreground [--app-header-height:6px]">
    <main className="flex min-h-[calc(100dvh-6px)] min-w-0 flex-1 items-center justify-center px-5 py-12">
      <section aria-labelledby="error-title" className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-10">
        <div className="mb-8 flex items-center justify-between gap-4">
          <span className="text-xs font-medium tracking-widest text-muted-foreground">L8EDITOR / FEHLERBERICHT</span>
          <span className="flex size-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive"><TriangleAlert aria-hidden="true" className="size-5" /></span>
        </div>
        <h1 id="error-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">Hier ging etwas schief.</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Versuche es erneut. Wenn der Fehler bleibt, melde ihn. Der Bericht hängt schon an.</p>
        <div className="mt-7 flex flex-wrap gap-2">
          <Button size="lg" disabled={retrying} onClick={() => void retry()}><RotateCcw aria-hidden="true" />{retrying ? 'Wird versucht…' : 'Erneut versuchen'}</Button>
          <Button size="lg" variant="outline" onClick={startProblemReport}><MessageSquareWarning aria-hidden="true" />Problem melden</Button>
          <Button size="lg" variant="ghost" onClick={() => void copy()}>
            {copyState === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copyState === 'copied' ? 'Bericht kopiert' : 'Fehler kopieren'}
          </Button>
        </div>
        <p role="status" className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {copyState === 'failed' ? 'Kopieren nicht möglich. Öffne die Details und kopiere den Bericht manuell.' : copyState === 'copied' ? 'Bereit zum Einfügen. Prüfe den Bericht vor dem Teilen auf persönliche Daten.' : 'Der Bericht enthält die Fehlermeldung und technische Details.'}
        </p>
        {retryFailed && <p role="alert" className="mt-3 text-sm text-destructive">Der erneute Versuch ist fehlgeschlagen. Du kannst den Fehlerbericht weiterhin kopieren.</p>}
        <details className="mt-8 border-t border-border pt-5">
          <summary className="cursor-pointer rounded text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">Technische Details</summary>
          <pre tabIndex={0} aria-label="Fehlerbericht" className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-border bg-muted/40 p-4 font-mono text-xs leading-relaxed select-text">{report}</pre>
        </details>
      </section>
    </main>
    {chatOpen && <ChatDock open onClose={() => setChatOpen(false)} />}
    </div>
  );
}
