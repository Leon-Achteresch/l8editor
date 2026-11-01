export function formatCommandShortcut(hint: string | undefined): string | undefined {
  return hint?.split(" / ")[0].replace(/^Physical\+/, "").split("+").map((key) => {
    const symbols: Record<string, string> = { Cmd: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃", Control: "⌃", Mod: "⌘", Space: "␣", Enter: "↵", Backspace: "⌫", Delete: "⌦", Escape: "Esc" };
    return symbols[key] ?? key;
  }).join(" ");
}
