import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isEndpointUrl } from "./lib/endpoint-url";
import type { AiChatEndpointFormProps } from "./types/ai-chat-endpoint-form";

const INVALID_URL = "Ungültige Adresse. Beispiel: http://localhost:8000/v1";

export function AiChatEndpointForm({ baseUrl, error, onSave, onCancel, onRemove }: AiChatEndpointFormProps) {
  const id = useId();
  const [url, setUrl] = useState(baseUrl ?? "");
  const [key, setKey] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edited, setEdited] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = url.trim();
    if (!isEndpointUrl(value)) { setInvalid(true); return; }
    setSaving(true);
    setEdited(false);
    try { await onSave(value, key); } finally { setSaving(false); }
  };
  const alert = invalid ? INVALID_URL : edited ? null : error;
  const aboutKey = alert?.includes("API-Key") ?? false;
  const hint = baseUrl === null ? "Der API-Key liegt im Schlüsselbund dieses Geräts." : "Gib den API-Key neu ein, falls der Server einen braucht. Sonst wird er gelöscht.";
  const edit = (change: () => void) => { change(); setInvalid(false); setEdited(true); };
  return <form className="ai-chat-key" onSubmit={(event) => void submit(event)}>
    <p>Ein Server mit OpenAI-kompatibler API, etwa vLLM oder ein eigener Proxy.</p>
    <label htmlFor={`${id}-url`}>Adresse</label>
    <Input id={`${id}-url`} inputMode="url" autoComplete="off" spellCheck={false} placeholder="http://localhost:8000/v1" value={url} aria-invalid={(alert !== null && !aboutKey) || undefined} aria-describedby={`${id}-hint`} onChange={(event) => edit(() => setUrl(event.target.value))} />
    <label htmlFor={`${id}-key`}>API-Key (optional)</label>
    <Input id={`${id}-key`} type="password" autoComplete="off" spellCheck={false} value={key} aria-invalid={aboutKey || undefined} aria-describedby={`${id}-hint`} onChange={(event) => edit(() => setKey(event.target.value))} />
    <small id={`${id}-hint`} role={alert ? "alert" : undefined}>{alert ?? hint}</small>
    <div className="ai-chat-key-actions">
      <Button type="submit" disabled={!url.trim() || saving}>Speichern</Button>
      {baseUrl !== null && <><Button type="button" variant="ghost" onClick={onCancel}>Abbrechen</Button><Button type="button" variant="ghost" onClick={onRemove}>Entfernen</Button></>}
    </div>
  </form>;
}
