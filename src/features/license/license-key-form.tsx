import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import type { LicenseKeyFormProps } from "./types/license-key-form";

export function LicenseKeyForm({ busy, error, onActivate, onLoadFile }: LicenseKeyFormProps) {
  const id = useId();
  const [key, setKey] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (key.trim()) onActivate(key.trim());
  };
  return <SettingsGroup id="license-key-title" title="Lizenz eingeben">
    <SettingsRow title="Lizenzschlüssel" description="Aus der Kaufbestätigung. Liegt danach im Schlüsselbund dieses Geräts.">
      <form className="license-key-form" onSubmit={submit}>
        <Input id={id} aria-label="Lizenzschlüssel" autoComplete="off" spellCheck={false} value={key} aria-invalid={Boolean(error) || undefined} onChange={(event) => setKey(event.target.value)} />
        <Button type="submit" disabled={busy || !key.trim()}>Aktivieren</Button>
      </form>
      {error && <p role="alert">{error}</p>}
    </SettingsRow>
    <SettingsRow title="Lizenzdatei" description="Alternativ die heruntergeladene Datei laden."
      control={<Button variant="secondary" disabled={busy} onClick={onLoadFile}>Laden …</Button>} />
  </SettingsGroup>;
}
