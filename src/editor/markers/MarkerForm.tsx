import { useState } from "react";
import { Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MARKER_COLORS } from "./lib/marker-colors";
import type { MarkerFormProps } from "./types/markers";

const NAME_LIMIT = 200;

export function MarkerForm({ marker, comp, busy, execute, onClose }: MarkerFormProps) {
  const [name, setName] = useState(marker.comment);
  const [label, setLabel] = useState(marker.label);
  const colors = MARKER_COLORS.some((color) => color.value === marker.label) ? MARKER_COLORS : [{ value: marker.label, label: "Unverändert" }, ...MARKER_COLORS];
  const run = async (command: string, params: Record<string, unknown>) => { if (await execute(command, { comp, index: marker.index, ...params })) onClose(); };
  return <form className="studio-form marker-form" onSubmit={(event) => { event.preventDefault(); void run("markers.set", { comment: name.trim(), label }); }}>
    <label className="studio-field">Name<Input autoFocus maxLength={NAME_LIMIT} value={name} placeholder="Zum Beispiel ein Kapitel" onChange={(event) => setName(event.target.value)} /></label>
    <label className="studio-field">Farbe<StudioSelect aria-label="Markerfarbe" value={label} disabled={busy} onValueChange={setLabel} options={colors} /></label>
    <div className="studio-actions">
      <Button type="submit" size="sm" disabled={busy}>Übernehmen</Button>
      <IconButton icon={<Trash2 size={13} />} title="Marker löschen" tooltip="Marker löschen" disabled={busy} onClick={() => void run("markers.delete", {})} />
    </div>
  </form>;
}
