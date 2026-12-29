import type { KeyboardLayout, KeyboardWithLayout } from "../types/keyboard-layout";
import { physicalKeyCode } from "./physical-key-code";

const POSITION_KEYS = new Set(["-", "=", "[", "]", ";", "'", ",", ".", "/", "\\", "`"]);

let layout: KeyboardLayout = null;
let loading: Promise<KeyboardLayout> | null = null;

function layoutSource(): KeyboardWithLayout | null {
  const keyboard: unknown = "keyboard" in navigator ? navigator.keyboard : null;
  return typeof keyboard === "object" && keyboard !== null && "getLayoutMap" in keyboard ? keyboard as KeyboardWithLayout : null;
}

export function loadKeyboardLayout() {
  loading ??= (layoutSource()?.getLayoutMap() ?? Promise.resolve(null)).then((map) => { layout = map; return map; }, () => null);
  return loading;
}

export function keyboardLayout() {
  return layout;
}

function splitShortcut(shortcut: string) {
  const parts = shortcut.split(/\+(?!$)/);
  return { modifiers: parts.slice(0, -1), key: parts.at(-1) ?? "" };
}

export function reachableShortcut(shortcut: string, map = layout) {
  if (!map || shortcut.startsWith("Physical+")) return shortcut;
  const { key } = splitShortcut(shortcut);
  return POSITION_KEYS.has(key) && ![...map.values()].includes(key) ? `Physical+${shortcut}` : shortcut;
}

function keyPosition(key: string, map: KeyboardLayout) {
  return [...map ?? []].find(([, printed]) => printed === key.toLowerCase())?.[0] ?? physicalKeyCode(key);
}

export function shortcutPosition(shortcut: string, mac: boolean, map = layout) {
  const { modifiers, key } = splitShortcut(reachableShortcut(shortcut, map));
  const physical = modifiers[0] === "Physical";
  const held = modifiers.filter((modifier) => modifier !== "Physical").map((modifier) => !mac && modifier === "Ctrl" ? "Cmd" : modifier);
  return [...new Set(held)].sort().concat(physical ? physicalKeyCode(key) : keyPosition(key, map)).join("+");
}

export function printedShortcut(shortcut: string, map = layout) {
  const { modifiers, key } = splitShortcut(reachableShortcut(shortcut, map));
  const printed = modifiers[0] === "Physical" ? map?.get(physicalKeyCode(key))?.toLocaleUpperCase("de") : undefined;
  return [...modifiers.filter((modifier) => modifier !== "Physical"), printed && printed !== "SS" ? printed : printed ? "ß" : key].join("+");
}
