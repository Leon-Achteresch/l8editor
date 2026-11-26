const PUNCTUATION_CODES = new Map<string, string>([
  ["-", "Minus"], ["=", "Equal"], ["+", "Equal"], ["Equals", "Equal"], ["Plus", "Equal"],
  ["[", "BracketLeft"], ["OpenBracket", "BracketLeft"], ["]", "BracketRight"], ["CloseBracket", "BracketRight"],
  [";", "Semicolon"], ["'", "Quote"], [",", "Comma"], [".", "Period"], ["/", "Slash"],
  ["\\", "Backslash"], ["`", "Backquote"], ["Backtick", "Backquote"],
]);

/** Engine presets use US-position names, whereas DOM events use hardware codes. */
export function physicalKeyCode(key: string) {
  if (/^[A-Z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  return PUNCTUATION_CODES.get(key) ?? key;
}
