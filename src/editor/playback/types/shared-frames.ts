export interface WebViewMessenger {
  addEventListener: (type: "sharedbufferreceived", listener: (event: Event & { getBuffer?: () => ArrayBuffer }) => void) => void;
  removeEventListener: (type: "sharedbufferreceived", listener: (event: Event & { getBuffer?: () => ArrayBuffer }) => void) => void;
  releaseBuffer?: (buffer: ArrayBuffer) => void;
}
