import { LOCAL_ONLY } from "@/auth/lib/auth-config";
import { useContext } from "react";
import { motion } from "motion/react";
import { EASE_OUT } from "@/lib/ease";
import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { DesktopUpdateContext } from "./lib/update-context";
import { DesktopSessionContext } from "./lib/session-context";
import { useDesktopInfo } from "./hooks/use-desktop-info";

export function UpdateSettings() {
  const { data: info, isPending, isError } = useDesktopInfo();
  const updates = useContext(DesktopUpdateContext);
  const session = useContext(DesktopSessionContext);
  const phase = updates?.phase ?? "idle";
  const enabled = Boolean(info?.updatesConfigured && session);
  const busy = ["checking", "downloading", "installing"].includes(phase);
  const messages = {
    idle: "Sucht beim Start und alle vier Stunden automatisch.",
    unavailable: LOCAL_ONLY ? "Im lokalen Betrieb deaktiviert." : "Verfügbar in eingerichteten Release-Builds nach der Anmeldung.",
    checking: "Suche nach Updates …", current: "Du verwendest die aktuelle Version.",
    available: `Version ${updates?.version} ist verfügbar.`,
    downloading: "Update wird geladen und die Signatur wird geprüft …",
    downloaded: "Download geprüft. Ungespeicherte Änderungen werden vor der Installation gesichert.",
    installing: "Update wird installiert …", installed: "Update installiert. Starte die App neu, wenn es passt.",
    error: "Updates konnten nicht geprüft werden.",
  };
  const status = isPending ? "App-Version wird ermittelt …" : isError ? "App-Informationen nicht verfügbar." : !info ? "In der Desktop-App verfügbar." : !enabled ? messages.unavailable : messages[phase];
  const details = Boolean(updates?.error || phase === "downloading" || updates?.notes || updates?.checkedAt);
  return <SettingsGroup id="desktop-updates-title" title="Updates">
    <SettingsRow title="Version" control={<span className="settings-value">{info ? `v${info.version} · ${info.platform} ${info.arch}` : "Browser"}</span>} />
    <SettingsRow title="Status" description={<span role="status"><motion.span key={status} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18, ease: EASE_OUT }}>{status}</motion.span></span>} control={info && <div className="desktop-update-actions">
      {phase === "available" && <Button variant="default" size="sm" onClick={() => void updates?.download()}>Update laden</Button>}
      {phase === "downloaded" && <Button variant="default" size="sm" onClick={() => void updates?.install()}>Speichern & installieren</Button>}
      {phase === "installed" && <Button variant="default" size="sm" onClick={() => void updates?.restart()}>Jetzt neu starten</Button>}
      <Button variant="secondary" size="sm" disabled={!enabled || busy || ["downloaded", "installed"].includes(phase)} onClick={() => void updates?.check()}>{phase === "checking" ? "Prüfen …" : "Nach Updates suchen"}</Button>
    </div>}>
      {details && <>
        {updates?.error && <p role="alert">{updates.error}</p>}
        {phase === "downloading" && <progress className="desktop-update-progress" aria-label="Update herunterladen" value={updates?.total ? updates.downloaded : undefined} max={updates?.total ?? undefined} />}
        {updates?.notes && <details className="desktop-release-notes"><summary>Was ist neu?</summary><pre>{updates.notes}</pre></details>}
        {updates?.checkedAt && <p className="settings-meta">Zuletzt geprüft: {new Date(updates.checkedAt).toLocaleString("de-DE")}</p>}
      </>}
    </SettingsRow>
  </SettingsGroup>;
}
