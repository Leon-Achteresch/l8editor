import { useEffect, useRef } from "react";

const END_TOLERANCE = 40;

export function useStickToEnd(started: boolean, ...changes: unknown[]) {
  const follow = useRef(started);
  follow.current = started;
  const log = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const stick = () => {
    const element = log.current;
    if (element && follow.current && atEnd.current) element.scrollTop = element.scrollHeight;
  };
  const onScroll = () => {
    const element = log.current;
    if (element) atEnd.current = element.scrollHeight - element.scrollTop - element.clientHeight < END_TOLERANCE;
  };
  const jump = () => { atEnd.current = true; };

  useEffect(stick, changes);

  useEffect(() => {
    if (!log.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(stick);
    observer.observe(log.current);
    return () => observer.disconnect();
  }, []);

  return { log, onScroll, stick, jump };
}
