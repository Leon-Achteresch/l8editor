export type SharedBufferEvent = Event & { getBuffer?: () => ArrayBuffer; additionalData?: unknown };

export interface WebViewMessenger {
  addEventListener: (type: "sharedbufferreceived", listener: (event: SharedBufferEvent) => void) => void;
  removeEventListener: (type: "sharedbufferreceived", listener: (event: SharedBufferEvent) => void) => void;
  releaseBuffer?: (buffer: ArrayBuffer) => void;
}
