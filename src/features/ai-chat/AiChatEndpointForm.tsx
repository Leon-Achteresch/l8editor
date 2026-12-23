import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isEndpointUrl } from "./lib/endpoint-url";
import type { AiChatEndpointFormProps } from "./types/ai-chat-endpoint-form";

const INVALID_URL = "Ungültige Adresse. Beispiel: http://localhost:8000/v1";

export function AiChatEndpointForm({ error, onSave }: AiChatEndpointFormProps) {
  const id = useId();
  const [url, setUrl] = useState("");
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
  const edit = (change: () => void) => { change(); setInvalid(false); setEdited(true); };
  return <form className="ai-chat-key" onSubmit={(event) => void submit(event)}>
    <p>Ein Server mit OpenAI-kompatibler API, etwa vLLM oder ein eigener Proxy.</p>
    <label htmlFor={`${id}-url`}>Adresse</label>
    <Input id={`${id}-url`} inputMode="url" autoComplete="off" spellCheck={false} placeholder="http://localhost:8000/v1" value={url} aria-invalid={Boolean(alert) || undefined} aria-describedby={`${id}-hint`} onChange={(event) => edit(() => setUrl(event.target.value))} />
    <label htmlFor={`${id}-key`}>API-Key (optional)</label>
    <Input id={`${id}-key`} type="password" autoComplete="off" spellCheck={false} value={key} onChange={(event) => edit(() => setKey(event.target.value))} />
    <small id={`${id}-hint`} role={alert ? "alert" : undefined}>{alert ?? "Der API-Key liegt im Schlüsselbund dieses Geräts."}</small>
    <Button type="submit" disabled={!url.trim() || saving}>Speichern</Button>
  </form>;
}
