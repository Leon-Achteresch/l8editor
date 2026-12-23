import type { ExternalToast, toast as sonnerToast } from "sonner";

type ShowToast = typeof sonnerToast;

const waiting: ((show: ShowToast) => void)[] = [];
let connected: ShowToast | null = null;
let onWaiting = () => {};

function whenConnected(work: (show: ShowToast) => void) {
  if (connected) { work(connected); return; }
  waiting.push(work);
  onWaiting();
}

export const toast = Object.assign(
  (message: string, options?: ExternalToast) => whenConnected((show) => { show(message, options); }),
  {
    success: (message: string, options?: ExternalToast) => whenConnected((show) => { show.success(message, options); }),
    info: (message: string, options?: ExternalToast) => whenConnected((show) => { show.info(message, options); }),
    warning: (message: string, options?: ExternalToast) => whenConnected((show) => { show.warning(message, options); }),
    error: (message: string, options?: ExternalToast) => whenConnected((show) => { show.error(message, options); }),
    dismiss: (id: string) => whenConnected((show) => { show.dismiss(id); }),
  },
);

export function connectToasts(show: ShowToast) {
  connected = show;
  for (const work of waiting.splice(0)) work(show);
  return () => { connected = null; };
}

export function watchWaitingToasts(listener: () => void) {
  onWaiting = listener;
  if (waiting.length > 0) listener();
  return () => { onWaiting = () => {}; };
}
