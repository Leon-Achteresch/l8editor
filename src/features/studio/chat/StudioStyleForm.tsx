import { useId, useState } from "react";
import type { FormEvent } from "react";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/error-message";
import type { StudioStyleFormProps } from "./types/studio-styles";

export function StudioStyleForm({ form, onChange, onSave, onCancel }: StudioStyleFormProps) {
  const id = useId();
  const { style, name, description, instructions } = form;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const complete = Boolean(name.trim() && instructions.trim());
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!complete) return;
    setSaving(true);
    setError(null);
    try { await onSave({ id: style?.id ?? crypto.randomUUID(), name: name.trim(), description: description.trim(), instructions: instructions.trim(), builtin: false, image: style?.image ?? null }); }
    catch (cause) { setError(errorMessage(cause, "Der Stil konnte nicht gespeichert werden.")); setSaving(false); }
  };
  return <form className="studio-style-form" onSubmit={(event) => void submit(event)}>
    <label htmlFor={`${id}-name`}>Name</label>
    <Input id={`${id}-name`} data-studio-control="field" autoFocus value={name} maxLength={60} onChange={(event) => onChange({ ...form, name: event.target.value })} />
    <label htmlFor={`${id}-text`}>Kurz beschrieben</label>
    <Input id={`${id}-text`} data-studio-control="field" value={description} maxLength={120} onChange={(event) => onChange({ ...form, description: event.target.value })} />
    <label htmlFor={`${id}-rules`}>Regeln für die KI</label>
    <MotionTextarea id={`${id}-rules`} rows={7} value={instructions} placeholder="Farben, Schriften, Tempo, Übergänge …" onChange={(event) => onChange({ ...form, instructions: event.target.value })} />
    {error && <p role="alert">{error}</p>}
    <footer><Button type="button" size="sm" variant="ghost" onClick={onCancel}>Abbrechen</Button><Button type="submit" size="sm" disabled={!complete || saving}>Speichern</Button></footer>
  </form>;
}
