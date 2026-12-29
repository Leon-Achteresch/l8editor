import { useEffect, useLayoutEffect, useRef, useState } from "react";

const END_TOLERANCE = 40;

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

  function onScroll() {
    const element = log.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    if (distance < END_TOLERANCE) following.current = true;
    else if (element.scrollTop < lastTop.current - 1) following.current = false;
    lastTop.current = element.scrollTop;
    setAway(!following.current);
  }

  useLayoutEffect(jump, [talk]);

  useEffect(() => {
    if (!log.current || !column.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(stick);
    observer.observe(log.current);
    observer.observe(column.current);
    return () => observer.disconnect();
  }, []);

  return { log, column, away, onScroll, jump };
}
