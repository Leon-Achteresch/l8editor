import { Button } from "@/components/ui/button";
import { CommandKeys } from "@/components/motion/command-palette/CommandKeys";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { useShortcutRecorder } from "./hooks/use-shortcut-recorder";
import type { ShortcutKeyButtonProps } from "./types/shortcut-table";

export function ShortcutKeyButton({ label, keys, recording, onStart, onRecorded, onProblem, onCancel }: ShortcutKeyButtonProps) {
  const button = useShortcutRecorder({ recording, onRecorded, onProblem, onCancel });
  return <Button ref={button} variant={recording ? "outline" : "ghost"} size="sm" className="shortcut-key-button" data-recording={recording || undefined} aria-label={recording ? `Neue Tasten für ${label} drücken` : keys ? undefined : `Kürzel für ${label} festlegen`}
    onClick={() => { if (!recording) onStart(); }} onBlur={() => { if (recording) onCancel(); }}>
    {recording ? "Tasten drücken …" : keys ? <><span className="sr-only">{label}: </span><CommandKeys hint={formatCommandShortcut(keys) ?? keys} /></> : "Festlegen"}
  </Button>;
}
