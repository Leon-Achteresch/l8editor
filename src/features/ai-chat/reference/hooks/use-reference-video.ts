import { useDebouncer } from "@tanstack/react-pacer";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { cancelReference, chooseReferenceFile, readReference } from "../lib/reference-client";
import { fileName } from "../lib/reference-file";
import type { ReferenceRange, ReferenceState, ReferenceWish } from "../types/reference-video";

const EMPTY: ReferenceState = { path: null, video: null, range: null, reading: null, error: null };
const DEFAULT_WISH: ReferenceWish = { closeness: "style", variants: 1, images: true };
const RANGE_PAUSE_MS = 600;

export function useReferenceVideo() {
  const [state, setState] = useState<ReferenceState>(EMPTY);
  const [wish, setWish] = useState<ReferenceWish>(DEFAULT_WISH);
  const running = useRef<string | null>(null);
  const laterRead = useDebouncer((path: string, range: ReferenceRange) => void read(path, range), { wait: RANGE_PAUSE_MS });

  function stop() {
    laterRead.cancel();
    const id = running.current;
    running.current = null;
    if (id) cancelReference(id).catch((reason: unknown) => console.error("Die Analyse ließ sich nicht abbrechen.", reason));
  }

  useEffect(() => stop, []);

  async function read(path: string, range: ReferenceRange | null = null) {
    stop();
    const id = crypto.randomUUID();
    const isRunning = () => running.current === id;
    running.current = id;
    setState((latest) => ({ ...latest, range, reading: { id, path, name: fileName(path), progress: 0 }, error: null }));
    try {
      const video = await readReference(id, path, range, (progress) => {
        if (isRunning()) setState((latest) => latest.reading ? { ...latest, reading: { ...latest.reading, progress } } : latest);
      });
      if (isRunning()) setState({ path, video, range: null, reading: null, error: null });
    } catch (reason) {
      if (isRunning()) setState((latest) => ({ ...latest, range: null, reading: null, error: errorMessage(reason, "Das Video konnte nicht ausgewertet werden.") }));
    } finally {
      if (isRunning()) running.current = null;
    }
  }

  async function choose() {
    try {
      const path = await chooseReferenceFile();
      if (path) await read(path);
    } catch (reason) {
      setState((latest) => ({ ...latest, error: errorMessage(reason, "Die Dateiauswahl ließ sich nicht öffnen.") }));
    }
  }

  function cancel() {
    stop();
    setState((latest) => latest.video ? { ...latest, range: null, reading: null } : EMPTY);
  }

  function dismissError() {
    setState((latest) => latest.video ? { ...latest, error: null } : EMPTY);
  }

  function clear() {
    stop();
    setState(EMPTY);
    setWish(DEFAULT_WISH);
  }

  function selectRange(range: ReferenceRange) {
    if (!state.path || !state.video) return;
    stop();
    const unchanged = range.start === state.video.start && range.end === state.video.end;
    setState((latest) => ({ ...latest, range: unchanged ? null : range, reading: null, error: null }));
    if (!unchanged) laterRead.maybeExecute(state.path, range);
  }

  return {
    ...state,
    busy: state.reading !== null || state.range !== null,
    wish,
    choose,
    read,
    cancel,
    dismissError,
    clear,
    selectRange,
    changeWish: (change: Partial<ReferenceWish>) => setWish((latest) => ({ ...latest, ...change })),
  };
}
