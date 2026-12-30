import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AiChatKeyFormProps } from "./types/ai-chat-key-form";

const KEY_PREFIX = "sk-ant-";
const INTRO = "Die KI bearbeitet dein Projekt und macht aus Problemen und Ideen GitHub-Issues. Für Anthropic brauchst du einen eigenen API-Key.";

export function AiChatKeyForm({ intro = INTRO, error, onSave }: AiChatKeyFormProps) {
  const id = useId();
  const [key, setKey] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edited, setEdited] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = key.trim();
    if (!value.startsWith(KEY_PREFIX)) { setInvalid(true); return; }
    setSaving(true);
    setEdited(false);
    try { await onSave(value); } finally { setSaving(false); }
  };
  const alert = invalid ? "Der API-Key beginnt mit sk-ant-." : edited ? null : error;
  return <form className="ai-chat-key" onSubmit={(event) => void submit(event)}>
    <p>{intro}</p>
    <label htmlFor={id}>Anthropic-API-Key</label>
    <Input id={id} type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" value={key} aria-invalid={Boolean(alert) || undefined} aria-describedby={`${id}-hint`} onChange={(event) => { setKey(event.target.value); setInvalid(false); setEdited(true); }} />
    <small id={`${id}-hint`} role={alert ? "alert" : undefined}>{alert ?? "Liegt im Schlüsselbund dieses Geräts."}</small>
    <Button type="submit" disabled={!key.trim() || saving}>Speichern</Button>
  </form>;
}
