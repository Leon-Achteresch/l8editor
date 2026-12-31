import { useEffect, useLayoutEffect, useRef, useState } from "react";

const END_TOLERANCE = 40;

function isAtEnd({ scrollHeight, scrollTop, clientHeight }: HTMLElement) {
  return scrollHeight - scrollTop - clientHeight < END_TOLERANCE;
}

export function useTalkScroll(talk: string | null) {
  const log = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const lastTop = useRef(0);
  const [away, setAway] = useState(false);

  function stick() {
    const element = log.current;
    if (!element || !following.current) return;
    element.scrollTop = element.scrollHeight;
    lastTop.current = element.scrollTop;
  }

  function jump() {
    following.current = true;
    setAway(false);
    stick();
  }

  function release() {
    following.current = false;
    setAway(true);
  }

  function onScroll() {
    const element = log.current;
    if (!element) return;
    if (isAtEnd(element)) following.current = true;
    else if (element.scrollTop < lastTop.current - 1) following.current = false;
    lastTop.current = element.scrollTop;
    setAway(!following.current);
  }

  function settle() {
    if (log.current && isAtEnd(log.current)) jump();
    else stick();
  }

  useLayoutEffect(jump, [talk]);

  useEffect(() => {
    if (!log.current || !column.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(settle);
    observer.observe(log.current);
    observer.observe(column.current);
    return () => observer.disconnect();
  }, []);

  return { log, column, away, onScroll, jump, release };
}
