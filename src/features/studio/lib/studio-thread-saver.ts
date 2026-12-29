export function createThreadSaver(write: (thread: string) => Promise<void>) {
  const active = new Map<string, Promise<void>>();
  const waiting = new Map<string, Promise<void>>();

  function start(thread: string) {
    const writing = write(thread).finally(() => active.delete(thread));
    active.set(thread, writing);
    return writing;
  }

  return function save(thread: string): Promise<void> {
    const next = waiting.get(thread);
    if (next) return next;
    const current = active.get(thread);
    if (!current) return start(thread);
    const later = current.catch(() => undefined).then(() => {
      waiting.delete(thread);
      return start(thread);
    });
    waiting.set(thread, later);
    return later;
  };
}
