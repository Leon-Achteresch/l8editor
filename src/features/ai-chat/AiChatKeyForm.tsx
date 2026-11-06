import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AiChatKeyFormProps } from "./types/ai-chat-key-form";

const KEY_PREFIX = "sk-ant-";

export function AiChatKeyForm({ onSave }: AiChatKeyFormProps) {
  const id = useId();
  const [key, setKey] = useState("");
  const [invalid, setInvalid] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = key.trim();
    if (!value.startsWith(KEY_PREFIX)) { setInvalid(true); return; }
    onSave(value);
  };
  return <form className="ai-chat-key" onSubmit={submit}>
    <p>Beschreibe Probleme und Ideen, der Chat macht daraus GitHub-Issues. Dafür brauchst du einen eigenen Anthropic-API-Key.</p>
    <label htmlFor={id}>Anthropic-API-Key</label>
    <Input id={id} type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" value={key} aria-invalid={invalid || undefined} aria-describedby={`${id}-hint`} onChange={(event) => { setKey(event.target.value); setInvalid(false); }} />
    <small id={`${id}-hint`} role={invalid ? "alert" : undefined}>{invalid ? "Der Key beginnt mit sk-ant-." : "Bleibt nur auf diesem Gerät gespeichert."}</small>
    <Button type="submit" disabled={!key.trim()}>Speichern</Button>
  </form>;
}
