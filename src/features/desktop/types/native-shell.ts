export interface NativeShellSession {
  checkUpdates: () => Promise<void>;
  installing: boolean;
}

export type RegisterNativeShellSession = (session: NativeShellSession) => () => void;
