export interface LiveValue<T> {
  subscribe: (listener: () => void) => () => void;
  get: () => T;
  set: (next: T) => void;
}
