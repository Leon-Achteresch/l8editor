import { useContext } from "react";
import { MotionButton } from "@/components/interaction/MotionButton";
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
    idle: "Beim Start und alle vier Stunden automatisch nach Updates suchen.",
    unavailable: "Updates sind in einem eingerichteten Release-Build nach der Anmeldung verfügbar.",
    checking: "Suche nach Updates …", current: "Du verwendest die aktuelle Version.",
    available: `Version ${updates?.version} ist verfügbar.`,
    downloading: "Update wird geladen und die Signatur wird geprüft …",
    downloaded: "Download geprüft. Vor der Installation werden ungespeicherte Änderungen gesichert.",
    installing: "Update wird installiert …", installed: "Update installiert. Starte die App neu, wenn es passt.",
    error: "Updates konnten nicht geprüft werden.",
  };
  return <section className="desktop-settings" aria-labelledby="desktop-updates-title">
    <div className="desktop-settings-heading"><h2 id="desktop-updates-title">Updates</h2><span>{info ? `v${info.version} · ${info.platform} ${info.arch}` : "Browser"}</span></div>
    <p role="status">{isPending ? "App-Version wird ermittelt …" : isError ? "App-Informationen nicht verfügbar." : !info ? "Native Funktionen und App-Updates stehen in der Desktop-App bereit." : !enabled ? messages.unavailable : messages[phase]}</p>
    {updates?.error && <p role="alert">{updates.error}</p>}
    {phase === "downloading" && <progress className="desktop-update-progress" aria-label="Update herunterladen" value={updates?.total ? updates.downloaded : undefined} max={updates?.total ?? undefined} />}
    {updates?.notes && <details className="desktop-release-notes"><summary>Was ist neu?</summary><pre>{updates.notes}</pre></details>}
    {info && <div className="desktop-update-actions">
      <MotionButton size="small" disabled={!enabled || busy || ["downloaded", "installed"].includes(phase)} onClick={() => void updates?.check()}>{phase === "checking" ? "Prüfen …" : "Nach Updates suchen"}</MotionButton>
      {phase === "available" && <MotionButton size="small" onClick={() => void updates?.download()}>Update laden</MotionButton>}
      {phase === "downloaded" && <MotionButton size="small" onClick={() => void updates?.install()}>Speichern & installieren</MotionButton>}
      {phase === "installed" && <MotionButton size="small" onClick={() => void updates?.restart()}>Jetzt neu starten</MotionButton>}
    </div>}
    {updates?.checkedAt && <p className="mt-4">Zuletzt geprüft: {new Date(updates.checkedAt).toLocaleString("de-DE")}</p>}
  </section>;
}
