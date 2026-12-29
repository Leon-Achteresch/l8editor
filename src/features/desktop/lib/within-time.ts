import { ProjectBusyError } from "./project-busy-error";

export function withinTime<T>(work: Promise<T>, timeoutMs: number | undefined) {
  if (timeoutMs === undefined) return work;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new ProjectBusyError()), timeoutMs);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
