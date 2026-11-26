import { useLayoutEffect, useRef, useState } from "react";
import { useDebouncedValue } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";
import { defaultDebounceOptions } from "@/lib/pacer";
import { useOnOpen } from "@/hooks/use-on-open";
import { engineCall } from "../../lib/engine";
import { EXPRESSION_QUERY_LIMIT, expressionSearchSchema } from "../lib/expression-search";
import type { ExpressionHit, ExpressionSearchProps } from "../types/expression-search";

export function useExpressionSearch(options: ExpressionSearchProps) {
  const [query, setQuery] = useState("");
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const inFlight = useRef(false);
  useOnOpen(options.open, () => {
    setQuery("");
    setNavigationError(null);
  });
  const projectKey = JSON.stringify([options.projectGeneration, options.projectPath]);
  const session = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    // A later visit with identical text is a new destination for UI feedback.
    session.current = Symbol();
    return () => { session.current = null; };
  }, [options.open, projectKey, query]);
  const text = query.trim();
  const valid = Array.from(text).length <= EXPRESSION_QUERY_LIMIT;
  const requested = options.open && !options.busy && valid ? text : "";
  const [settled] = useDebouncedValue(requested, defaultDebounceOptions);
  const ready = Boolean(requested) && settled === requested;
  const result = useQuery({
    queryKey: ["expression-search", projectKey, options.revision, settled],
    queryFn: async () => {
      const response = expressionSearchSchema.parse(await engineCall("expr.search", { query: settled }));
      if (response.query !== settled) throw new Error("Die Suchantwort gehört zu einer anderen Eingabe.");
      return response;
    },
    enabled: ready,
    retry: false, refetchOnWindowFocus: false,
  });
  const searching = Boolean(requested) && (!ready || result.isFetching);
  const data = ready && !result.isFetching ? result.data : undefined;
  const navigate = async (hit: ExpressionHit) => {
    const origin = session.current;
    if (!origin || !data || opening || inFlight.current || options.busy || !data.matches.includes(hit)) return;
    inFlight.current = true; setOpening(true); setNavigationError(null);
    try {
      const succeeded = await options.execute("expr.reveal", { revision: data.revision, comp: hit.comp, layer: hit.layer, prop: hit.prop, path: hit.path });
      if (session.current !== origin) return;
      if (!succeeded) { setNavigationError("Fundstelle nicht mehr aktuell oder nicht erreichbar. Bitte erneut suchen."); return; }
      options.onReveal(hit); options.onOpenChange(false);
    } catch {
      if (session.current === origin) setNavigationError("Fundstelle konnte nicht geöffnet werden. Bitte erneut suchen.");
    } finally {
      inFlight.current = false;
      if (session.current !== null) setOpening(false);
    }
  };
  const error = !valid ? "Bitte höchstens 256 Zeichen suchen." : navigationError ?? (ready && result.isError ? "Suche fehlgeschlagen. Eingabe ändern oder Suche erneut öffnen." : null);
  const status = error || !text || searching || options.busy ? undefined : opening ? "Fundstelle wird geöffnet …" : data && data.total > data.matches.length ? `Erste ${data.matches.length} von ${data.total} Fundstellen · Suche eingrenzen.` : "Gespeicherte Expressiontexte · keine Auswertung";
  return { query, setQuery: (value: string) => { setNavigationError(null); setQuery(value); }, hits: error ? [] : data?.matches ?? [], status,
    disabled: options.busy || opening, navigate, emptyMessage: error ?? (!text ? "Expressiontext eingeben." : options.busy ? "Editor beschäftigt …" : searching ? "Expressiontexte werden durchsucht …" : "Keine passenden Expressiontexte.") };
}
