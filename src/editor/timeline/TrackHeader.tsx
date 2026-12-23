import { useState } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { EffectcraftIcon } from "../icons/EffectcraftIcon";
import { TrackMenu } from "./TrackMenu";
import { TrackNameField } from "./TrackNameField";
import { trackSwitches } from "./lib/track-switches";
import type { TrackHeaderProps } from "./types/track-header";

export function TrackHeader({ track, label, clips, busy, actions, execute }: TrackHeaderProps) {
  const [renaming, setRenaming] = useState(false);
  return <div className="timeline-track-header">
    <span>{label}</span>
    {renaming ? <TrackNameField name={track.name} onCommit={(name) => actions.rename(track.id, name)} onClose={() => setRenaming(false)} />
      : <strong title={track.name} onDoubleClick={() => { if (!busy) setRenaming(true); }}>{track.name}</strong>}
    <div className="track-switches">
      {trackSwitches(track.kind, clips).map(({ command, icon, title, on, layers }) => <IconButton key={command} size="icon-xs" icon={<EffectcraftIcon kind={icon} size={11} />} title={`${title}: ${label}`} tooltip={title}
        aria-pressed={on} data-on={on} disabled={busy || !layers.length} onClick={() => { void execute("layer.setSwitch", { layers, switch: command, value: !on }); }} />)}
      <TrackMenu track={track} label={label} busy={busy} actions={actions} onRename={() => setRenaming(true)} />
    </div>
  </div>;
}
