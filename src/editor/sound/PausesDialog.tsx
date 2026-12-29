import { useState } from "react";
import { Input } from "@/components/ui/input";
import { ToolDialog } from "../tools/ToolDialog";
import { useToolAction } from "../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../tools/types/editor-tool";
import { SoundClipField } from "./SoundClipField";
import { useSoundQuery } from "./hooks/use-sound-query";
import { initialSoundClip, soundClips } from "./lib/sound-clips";
import { formatSeconds, readPauses } from "./lib/sound-readings";

const FAILURE = "Die Pausen konnten nicht entfernt werden.";

export function PausesDialog({ comp, project, busy, execute, onClose }: EditorToolProps) {
  const clips = soundClips(comp).filter((clip) => !clip.switches?.locked);
  const [clip, setClip] = useState(() => initialSoundClip(clips, project.selectedLayers));
  const [shortest, setShortest] = useState("0.5");
  const [padding, setPadding] = useState("0.1");
  const action = useToolAction();
  const min = Number(shortest);
  const margin = Number(padding);
  const valid = shortest.trim() !== "" && padding.trim() !== "" && min >= 0.1 && min <= 30 && margin >= 0 && margin <= 2;
  const params = { comp: comp.id, layer: clip, min, padding: margin };
  const found = useSoundQuery("audio.silences", clips.length && valid ? params : null, readPauses);
  const count = found.data?.pauses.length ?? 0;
  const problem = !clips.length ? "In dieser Komposition ist kein Clip mit Ton." : !valid ? "Kürzeste Pause: 0,1 bis 30 s. Rand: 0 bis 2 s." : found.error;
  const note = found.loading ? "Pausen werden gesucht …" : found.data ? count ? `${count} ${count === 1 ? "Pause" : "Pausen"}, zusammen ${formatSeconds(found.data.seconds)}` : "Keine Pause gefunden." : undefined;
  const submit = () => action.run(async (active) => {
    if (!await execute("clip.removeSilences", params)) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="Pausen entfernen" description="Schneidet stille Stellen heraus und schließt die Lücken." submit="Pausen entfernen" pendingLabel="Wird geschnitten …"
    pending={action.pending} disabled={busy || !count} error={action.error ?? problem} note={note} onSubmit={() => void submit()} onClose={onClose}>
    <SoundClipField label="Clip" clips={clips} value={clip} disabled={action.pending} onChange={setClip} />
    <fieldset className="studio-fields" disabled={action.pending}>
      <label className="studio-field">Kürzeste Pause (s)<Input type="number" min="0.1" max="30" step="0.1" value={shortest} onChange={(event) => setShortest(event.target.value)} /></label>
      <label className="studio-field">Rand um Sprache (s)<Input type="number" min="0" max="2" step="0.05" value={padding} onChange={(event) => setPadding(event.target.value)} /></label>
    </fieldset>
  </ToolDialog>;
}
