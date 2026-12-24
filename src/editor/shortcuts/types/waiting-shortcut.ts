import type { LiveValue } from "../../playback/types/live-value";
import type { ShortcutBinding } from "./shortcuts";

export interface WaitingShortcut {
  binding: ShortcutBinding;
  key: string;
  pressedAt: number;
}

export interface WaitingShortcutsOptions {
  busy: boolean;
  playing: boolean;
  running?: LiveValue<boolean>;
  onReady: (shortcut: WaitingShortcut) => void;
}
