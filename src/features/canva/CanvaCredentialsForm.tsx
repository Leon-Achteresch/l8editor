import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CanvaCredentialsFormProps } from "./types/canva";

export function CanvaCredentialsForm({ redirectUri, pending, onSave, onOpenPortal }: CanvaCredentialsFormProps) {
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  return <form className="canva-credentials" onSubmit={event => { event.preventDefault(); onSave(clientId, clientSecret); }}>
    <ol>
      <li>Im <a href="https://www.canva.com/developers/integrations" onClick={event => { event.preventDefault(); onOpenPortal(); }}>Canva Developer Portal</a> eine Integration anlegen.</li>
      <li>Scopes <code>design:meta:read</code> und <code>design:content:read</code> aktivieren.</li>
      <li>Als Redirect-URL <code>{redirectUri}</code> eintragen.</li>
    </ol>
    <div className="canva-credentials-field"><Label htmlFor="canva-client-id">Client-ID</Label><Input id="canva-client-id" autoComplete="off" spellCheck={false} required value={clientId} onChange={event => setClientId(event.target.value)} /></div>
    <div className="canva-credentials-field"><Label htmlFor="canva-client-secret">Client-Secret</Label><Input id="canva-client-secret" type="password" autoComplete="off" required value={clientSecret} onChange={event => setClientSecret(event.target.value)} /></div>
    <footer><span>Bleibt im System-Schlüsselbund dieses Geräts.</span><Button type="submit" size="sm" disabled={pending || !clientId.trim() || !clientSecret.trim()}>Speichern</Button></footer>
  </form>;
}
