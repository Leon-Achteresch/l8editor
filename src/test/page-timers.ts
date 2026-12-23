export function trackPageTimers() {
  const { setTimeout: startTimeout, setInterval: startInterval } = globalThis;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const track = <Timer extends ReturnType<typeof setTimeout>>(timer: Timer) => {
    timers.add(timer);
    return timer;
  };
  globalThis.setTimeout = Object.assign((...args: Parameters<typeof setTimeout>) => track(startTimeout(...args)), startTimeout);
  globalThis.setInterval = Object.assign((...args: Parameters<typeof setInterval>) => track(startInterval(...args)), startInterval);
  return () => {
    globalThis.setTimeout = startTimeout;
    globalThis.setInterval = startInterval;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  };
}
