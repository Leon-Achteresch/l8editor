import { useState } from "react";
import { Plus, RotateCcw, X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { SettingsRow } from "@/features/preferences/settings-row";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { ShortcutKeyButton } from "./shortcut-key-button";
import { replaceKeys } from "./lib/replace-keys";
import type { PendingShortcut, ShortcutRowProps } from "./types/shortcut-table";

export function ShortcutRow({ entry, onAssign, owners }: ShortcutRowProps) {
  const [recording, setRecording] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingShortcut | null>(null);
  const { command, label, menu, conflicts, changed, template } = entry;
  const start = (index: number) => { setRecording(index); setProblem(null); setPending(null); };
  const record = (index: number, keys: string) => {
    setRecording(null);
    setProblem(null);
    const next = { keys: replaceKeys(command.keys, index, keys), added: keys, owners: owners(entry, keys) };
    if (next.owners.length) setPending(next);
    else onAssign({ entry, keys: next.keys });
  };
  const takeOver = ({ keys, owners: released }: PendingShortcut) => {
    setPending(null);
    onAssign({ entry, keys, released });
  };
  const slots = recording === command.keys.length || !command.keys.length ? [...command.keys, ""] : command.keys;
  const description = conflicts.length ? <span className="shortcut-conflict">Auch bei: {conflicts.join(", ")}</span> : menu;
  return <SettingsRow title={label} description={description} control={<div className="shortcut-controls">
    <div className="shortcut-actions">
      {changed && <IconButton icon={<RotateCcw />} title="Auf Vorlage zurücksetzen" tooltip={`${label} auf die Vorlage zurücksetzen`} onClick={() => onAssign({ entry, keys: template })} />}
      {command.keys.length > 0 && <>
        <IconButton icon={<X />} title="Kürzel entfernen" tooltip={`Kürzel von ${label} entfernen`} onClick={() => onAssign({ entry, keys: [] })} />
        <IconButton icon={<Plus />} title="Weiteres Kürzel" tooltip={`Weiteres Kürzel für ${label}`} onClick={() => start(command.keys.length)} />
      </>}
    </div>
    {slots.map((keys, index) => <ShortcutKeyButton key={index} label={label} keys={keys} recording={recording === index} onStart={() => start(index)}
      onRecorded={(next) => record(index, next)} onProblem={setProblem} onCancel={() => { setRecording(null); setProblem(null); }} />)}
  </div>}>
    {(problem || pending) && <>
      {problem && <p role="alert">{problem}</p>}
      {pending && <div className="shortcut-takeover">
        <p role="alert">{formatCommandShortcut(pending.added)} gehört schon zu „{pending.owners.map((owner) => owner.entry.label).join("“ und „")}“.</p>
        <Button variant="secondary" size="sm" autoFocus onClick={() => takeOver(pending)}>Hierher verschieben</Button>
        <Button variant="ghost" size="sm" onClick={() => setPending(null)}>Abbrechen</Button>
      </div>}
    </>}
  </SettingsRow>;
}
