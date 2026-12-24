import { Fragment, useState } from "react";
import type { MouseEvent } from "react";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { EDITOR_COMMAND_LABELS } from "../lib/editor-command-labels";
import { clipMenuEntries, clipMenuTarget, trackMenuEntries } from "./lib/clip-menu";
import { keyframeMenuEntries, keyframeMenuTarget } from "../keyframes/lib/keyframe-menu";
import type { ClipContextMenuProps, ClipMenuEntry } from "./types/clip-menu";
import "./clip-tools.css";

export function ClipContextMenu({ comp, selectedLayers, commands, busy, execute, onCommand, children }: ClipContextMenuProps) {
  const [groups, setGroups] = useState<ClipMenuEntry[][]>([]);
  const [title, setTitle] = useState("Clip-Aktionen");
  const prepare = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest(".timeline-marker")) return;
    const keyframe = event.target instanceof Element ? keyframeMenuTarget(event.target) : null;
    if (keyframe && comp && !busy) {
      if (!keyframe.selected) void execute("keys.select", { comp: comp.id, keys: [keyframe.key], timeBase: "layer", selectProperties: true });
      setTitle("Keyframe-Aktionen");
      setGroups(keyframeMenuEntries());
      return;
    }
    setTitle("Clip-Aktionen");
    const target = event.target instanceof Element ? clipMenuTarget(event.target) : {};
    const clip = comp?.layers.find((layer) => layer.id === target.clip);
    if (!comp || busy || (!clip && !target.track)) { event.preventDefault(); event.stopPropagation(); return; }
    if (!clip) { setGroups(trackMenuEntries(target.track ?? "")); return; }
    const inside = selectedLayers.includes(clip.id);
    const mates = comp.clipGroups?.find((group) => group.includes(clip.id));
    if (!inside) void execute("layer.select", { layers: [clip.id] });
    const affected = inside ? selectedLayers : mates ?? [clip.id];
    setGroups(clipMenuEntries(comp.layers.filter((layer) => affected.includes(layer.id)), Boolean(mates)));
  };
  const enabled = (entry: ClipMenuEntry) => entry.command === "color.adjust" || (entry.command.startsWith("keys.") && entry.command !== "keys.paste") || (entry.command.startsWith("clip.") && entry.command !== "clip.pasteAttributes") || entry.command.startsWith("audio.") || entry.command.startsWith("layer.")
    || commands.some((command) => command.id === entry.command && command.enabled);
  const run = (entry: ClipMenuEntry) => { if (entry.params) void execute(entry.command, entry.params); else onCommand(entry.command); };
  return <ContextMenu>
    <ContextMenuTrigger asChild><div className="clip-menu-area" onContextMenuCapture={prepare}>{children}</div></ContextMenuTrigger>
    <ContextMenuContent data-density="compact" aria-label={title}>
      {groups.map((group, index) => <Fragment key={group[0].command + index}>
        {index > 0 && <ContextMenuSeparator />}
        {group.map((entry) => <ContextMenuItem key={`${entry.command}:${entry.label ?? ""}`} variant={entry.danger ? "destructive" : "default"} disabled={!enabled(entry)} onSelect={() => run(entry)}>{entry.label ?? EDITOR_COMMAND_LABELS[entry.command]}</ContextMenuItem>)}
      </Fragment>)}
    </ContextMenuContent>
  </ContextMenu>;
}
