import type { KeyPress } from "../types/key-press";
import { US_KEY_NAMES } from "./physical-key-code";

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock", "NumLock", "ScrollLock", "Fn"]);
const NAMED_KEYS: Record<string, string> = { " ": "Space" };
const NUMPAD_KEYS: Record<string, string> = { Multiply: "*", Add: "+", Subtract: "-", Divide: "/", Decimal: ".", Enter: "Enter" };
const RESERVED: Record<string, string> = {
  "Cmd+Shift+P": "Dieses Kürzel öffnet immer die Befehlszentrale.",
  "Cmd+Shift+O": "Dieses Kürzel startet im KI-Studio immer die Spracheingabe.",
  "Cmd+,": "Dieses Kürzel öffnet immer die Einstellungen.",
  "F1": "F1 öffnet immer die Begriffserklärungen.",
  "F6": "F6 springt in einer Führung immer zum Hinweis.",
  "Cmd+Q": "Dieses Kürzel beendet immer l8editor.",
  "Alt+F4": "Dieses Kürzel schließt immer das Fenster.",
};
const PRINTABLE_ASCII = /^[\x21-\x7e]$/;
const LETTER = /^[a-z]$/i;
const NAMED_KEY = /^(F\d{1,2}|Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|Insert|Delete|Backspace|Enter|Escape)$/;

function keyName({ key, code, shiftKey }: KeyPress) {
  if (code.startsWith("Numpad")) {
    const position = code.slice("Numpad".length);
    return /^\d$/.test(position) ? `Num${position}` : NUMPAD_KEYS[position] ? `Num${NUMPAD_KEYS[position]}` : null;
  }
  if (/^Digit\d$/.test(code)) return code.slice("Digit".length);
  if (NAMED_KEYS[key]) return NAMED_KEYS[key];
  const shiftedCharacter = key === "+" || (shiftKey && !LETTER.test(key));
  if (PRINTABLE_ASCII.test(key) && !(shiftedCharacter && US_KEY_NAMES.has(code))) return key.toUpperCase();
  if (NAMED_KEY.test(key)) return key;
  const position = US_KEY_NAMES.get(code);
  return position ? `Physical+${position}` : null;
}

export function recordedShortcut(event: KeyPress, mac: boolean): { keys: string } | { problem: string } | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  if (event.getModifierState?.("AltGraph")) return { problem: "Kürzel mit AltGr sind nicht möglich. Bitte Strg, Alt oder Umschalt nehmen." };
  if (event.key === "Tab") return { problem: "Tab bleibt für die Bedienung mit der Tastatur frei." };
  const name = keyName(event);
  if (!name) return { problem: "Diese Taste lässt sich nicht belegen." };
  const physical = name.startsWith("Physical+");
  const command = mac ? event.metaKey : event.ctrlKey;
  const modifiers = [mac && event.ctrlKey && "Ctrl", command && "Cmd", event.altKey && "Alt", event.shiftKey && "Shift"].filter((modifier) => typeof modifier === "string");
  const keys = [...(physical ? ["Physical"] : []), ...modifiers, physical ? name.slice("Physical+".length) : name].join("+");
  return RESERVED[keys] ? { problem: RESERVED[keys] } : { keys };
}
