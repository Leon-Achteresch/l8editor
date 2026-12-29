export type KeyboardLayout = ReadonlyMap<string, string> | null;

export interface KeyboardWithLayout {
  getLayoutMap: () => Promise<ReadonlyMap<string, string>>;
}
