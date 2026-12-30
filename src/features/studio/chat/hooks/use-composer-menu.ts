import { useEffect, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";
import { useStudioStore } from "../../lib/studio-store";
import { useStudioChat } from "../lib/studio-pane";
import { useStudioStyles } from "../../lib/studio-styles-store";
import { useStudioSkills } from "../../skills/lib/skills-store";
import { composerToken, withoutToken } from "../lib/composer-token";
import type { ComposerOption } from "../types/composer-menu";
import { useComposerOptions } from "./use-composer-options";

export function useComposerMenu(input: RefObject<HTMLTextAreaElement | null>, onManageStyles: () => void) {
  const text = useStudioChat((state) => state.draft.text);
  const change = useStudioChat((state) => state.changeDraft);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [closed, setClosed] = useState<string | null>(null);
  const [choice, setChoice] = useState({ query: "", index: 0 });
  const found = focused ? composerToken(text, Math.min(caret, text.length)) : null;
  const token = found && closed !== `${found.trigger}${found.start}` ? found : null;
  const options = useComposerOptions(token, onManageStyles);
  const loadStyles = useStudioStyles((state) => state.load);
  const showsStyles = token?.trigger === "#";
  useEffect(() => { if (showsStyles) void loadStyles(); }, [showsStyles, loadStyles]);
  const showsSkills = token?.trigger === "/";
  useEffect(() => { if (showsSkills) void useStudioSkills.getState().load(); }, [showsSkills]);
  const query = token ? `${token.trigger}${token.query}` : "";
  const selected = choice.query === query ? Math.min(choice.index, Math.max(0, options.length - 1)) : 0;

  function moveCaret(position: number) {
    setCaret(position);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(position, position); });
  }

  function pick(option: ComposerOption) {
    if (!token) return;
    const next = withoutToken(text, token);
    change({ text: next.text });
    option.onPick();
    moveCaret(option.key === "export" || option.key === "style" ? useStudioStore.getState().draft.text.length : next.caret);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!token) return false;
    if (event.key === "Escape") setClosed(`${token.trigger}${token.start}`);
    else if (event.key === "ArrowDown" && options.length) setChoice({ query, index: (selected + 1) % options.length });
    else if (event.key === "ArrowUp" && options.length) setChoice({ query, index: (selected + options.length - 1) % options.length });
    else if ((event.key === "Enter" || event.key === "Tab") && !event.shiftKey && options[selected]) pick(options[selected]);
    else return false;
    event.preventDefault();
    return true;
  }

  function track() {
    const position = input.current?.selectionStart ?? 0;
    setCaret(position);
    if (closed !== null && !composerToken(input.current?.value ?? "", position)) setClosed(null);
  }

  return { open: token !== null, trigger: token?.trigger ?? null, options, selected, pick, onKeyDown, track, setFocused, hover: (index: number) => setChoice({ query, index }) };
}
