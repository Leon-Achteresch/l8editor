import { FLIP_COMMAND, FLIPS } from "../../lib/flip-layers";
import type { TimelineClip } from "../../timeline/types/timeline-track";
import type { ClipMenuEntry, ClipMenuTarget } from "../types/clip-menu";

export function clipMenuTarget(element: Element): ClipMenuTarget {
  const clip = Number(element.closest("[data-clip]")?.getAttribute("data-clip"));
  const track = element.closest("[data-track]")?.getAttribute("data-track") ?? undefined;
  return { clip: Number.isSafeInteger(clip) && clip > 0 ? clip : undefined, track };
}

export function clipMenuEntries(clips: TimelineClip[], grouped: boolean): ClipMenuEntry[][] {
  const some = (test: (clip: TimelineClip) => boolean) => clips.some(test);
  const timed = some((clip) => ["Footage", "Composition"].includes(clip.type));
  const sound = some((clip) => Boolean(clip.hasAudio));
  const lock = !clips.every((clip) => clip.switches?.locked);
  const mute = some((clip) => clip.switches?.audio !== false);
  const hide = some((clip) => clip.switches?.video !== false);
  const visible = some((clip) => !clip.audioOnly);
  const picture = some((clip) => !clip.audioOnly && !["Camera", "Light"].includes(clip.type));
  return [
    [{ command: "edit.cut" }, { command: "edit.copy" }, { command: "edit.paste" }, { command: "clip.pasteAttributes" }, { command: "edit.duplicate" }],
    [{ command: "edit.splitLayer", label: "Am Abspielkopf teilen" }, { command: "clip.trimStart" }, { command: "clip.trimEnd" }, grouped ? { command: "clip.ungroup" } : { command: "clip.group" }],
    ...(visible ? [[{ command: "layer.arrange", params: { to: "front" }, label: "Ganz nach vorne" }, { command: "layer.arrange", params: { to: "back" }, label: "Ganz nach hinten" }]] : []),
    picture ? FLIPS.map((flip) => ({ command: FLIP_COMMAND, ...flip })) : [],
    [...(timed ? [{ command: "clip.speedRamp" }] : []), ...(visible ? [{ command: "color.adjust" }] : []), ...(sound ? [{ command: "audio.normalize" }, { command: "audio.duck" }, { command: "clip.removeSilences" }, { command: "audio.markBeats" }] : [])],
    [{ command: "layer.setSwitch", params: { switch: "lock", value: lock }, label: lock ? "Sperren" : "Entsperren" },
      ...(sound ? [{ command: "layer.setSwitch", params: { switch: "audio", value: !mute }, label: mute ? "Stummschalten" : "Ton einschalten" }] : []),
      ...(visible ? [{ command: "layer.setSwitch", params: { switch: "video", value: !hide }, label: hide ? "Ausblenden" : "Einblenden" }] : [])],
    [{ command: "edit.clear", danger: true }, { command: "clip.rippleDelete", danger: true }],
  ].filter((group) => group.length > 0);
}

export function trackMenuEntries(track: string): ClipMenuEntry[][] {
  return [
    [{ command: "edit.paste" }],
    [{ command: "clip.closeGaps", params: { track }, label: "Lücken in dieser Spur schließen" }, { command: "clip.selectFrom", params: { track }, label: "Spur ab Abspielkopf auswählen" }],
    [{ command: "clip.selectFrom" }, { command: "clip.splitAll" }, { command: "comp.addMarker" }],
  ];
}
