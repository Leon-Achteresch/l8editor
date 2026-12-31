import { useId } from "react";
import type { KeyboardEvent } from "react";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { useStudioStore } from "../lib/studio-store";
import { useStudioChat } from "./hooks/use-studio-chat";
import { runOf } from "../lib/studio-runs";
import { useAutoGrow } from "./hooks/use-auto-grow";
import { useComposerMenu } from "./hooks/use-composer-menu";
import { usePastedImages } from "./hooks/use-pasted-images";
import { lastSentText } from "./lib/last-sent";
import { StudioComposerMenu } from "./StudioComposerMenu";
import type { StudioComposerInputProps } from "./types/studio-composer";

const EMPTY_TEXTS = { "@": "Keine Medien oder Ebenen gefunden", "#": "Kein Stil gefunden", "/": "Kein Skill und keine Aktion gefunden" };

export function StudioComposerInput({ input, onSend, onManageStyles }: StudioComposerInputProps) {
  const id = useId();
  const text = useStudioChat((state) => state.draft.text);
  const plan = useStudioChat((state) => state.draft.plan);
  const change = useStudioChat((state) => state.changeDraft);
  const answering = useStudioChat((state) => runOf(state, state.activeThreadId) !== null);
  const started = useStudioChat((state) => state.activeThreadId !== null);
  const stop = useStudioChat((state) => state.stop);
  const menu = useComposerMenu(input, onManageStyles);
  const paste = usePastedImages();
  useAutoGrow(input, text);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || menu.onKeyDown(event)) return;
    if (event.key === "Escape" && answering) { event.preventDefault(); stop(); }
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); onSend(); }
    const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
    if (event.key !== "ArrowUp" || modified || text) return;
    const last = lastSentText(useStudioStore.getState());
    if (last) { event.preventDefault(); change({ text: last }); }
  };
  const placeholder = plan ? "Was soll die KI planen?" : answering ? "Nächste Nachricht …" : started ? "Was soll sich ändern?" : "Beschreib dein Video …";
  return <>
    {menu.open && <StudioComposerMenu id={`${id}-menu`} options={menu.options} selected={menu.selected} empty={EMPTY_TEXTS[menu.trigger ?? "@"]} onPick={menu.pick} onHover={menu.hover} />}
    <MotionTextarea ref={input} className="studio-composer-input" rows={1} aria-label="Nachricht" placeholder={placeholder} value={text}
      role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded={menu.open} aria-controls={menu.open ? `${id}-menu` : undefined} aria-activedescendant={menu.open && menu.options.length ? `${id}-menu-${menu.selected}` : undefined}
      onChange={(event) => { change({ text: event.target.value }); menu.track(); }} onSelect={menu.track} onFocus={() => menu.setFocused(true)} onBlur={() => menu.setFocused(false)} onKeyDown={onKeyDown} onPaste={paste} />
  </>;
}
