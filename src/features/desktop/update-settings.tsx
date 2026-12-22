import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { useContext } from "react";
import { motion } from "motion/react";
import { EASE_OUT } from "@/lib/ease";
import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { BUNDLED_RELEASES } from "@/features/release-notes/lib/bundled-releases";
import { ReleaseHistory } from "@/features/release-notes/ReleaseHistory";
import { SettingRow } from "@/features/settings/setting-row";
import { SettingSelect } from "@/features/settings/setting-select";
import { UPDATE_OPTIONS } from "@/features/settings/lib/setting-options";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { DesktopUpdateContext } from "./lib/update-context";
import { useDesktopInfo } from "./hooks/use-desktop-info";

export function UpdateSettings() {
  const { data: info, isPending, isError } = useDesktopInfo();
  const updates = useContext(DesktopUpdateContext);
  const mode = useEditorSettings((state) => state.updates.mode);
  const change = useEditorSettings((state) => state.change);
  const phase = updates?.phase ?? "idle";
  const enabled = Boolean(info?.updatesConfigured);
  const busy = ["checking", "downloading", "installing"].includes(phase);
  const messages = {
    idle: mode === "manual" ? "Sucht nur, wenn du es startest." : "Sucht beim Start und alle vier Stunden automatisch.",
    unavailable: "In diesem Build deaktiviert.",
    checking: "Suche nach Updates …", current: "Du verwendest die aktuelle Version.",
    available: `Version ${updates?.version} ist verfügbar.`,
    downloading: "Update wird geladen und die Signatur wird geprüft …",
    downloaded: updates?.waitingForExport ? "Wird installiert, sobald der Export fertig ist." : "Download geprüft. Ungespeicherte Änderungen werden vor der Installation gesichert.",
    installing: "Update wird installiert …", installed: "Update installiert. Starte die App neu, wenn es passt.",
    error: "Updates konnten nicht geprüft werden.",
  };
  const status = isPending ? "App-Version wird ermittelt …" : isError ? "App-Informationen nicht verfügbar." : !info ? "In der Desktop-App verfügbar." : !enabled ? messages.unavailable : messages[phase];
  const details = Boolean(updates?.error || phase === "downloading" || updates?.notes || updates?.checkedAt);
  return <SettingsGroup title="Updates">
    <SettingRow id="updates.status" control={<span className="settings-value">{info ? `v${info.version}` : "Browser"}</span>} />
    {enabled && <SettingSelect id="updates.mode" value={mode} options={UPDATE_OPTIONS} onChange={(next) => change("updates", { mode: next })} />}
    <SettingsRow title="Status" description={<span role="status"><motion.span key={status} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18, ease: EASE_OUT }}>{status}</motion.span></span>} control={info && <div className="desktop-update-actions">
      {phase === "available" && <Button variant="default" size="sm" onClick={() => void updates?.download()}>Update laden</Button>}
      {phase === "downloaded" && <Button variant="default" size="sm" onClick={() => void updates?.install()}>Speichern & installieren</Button>}
      {phase === "installed" && <Button variant="default" size="sm" onClick={() => void updates?.restart()}>Jetzt neu starten</Button>}
      <Button variant="secondary" size="sm" disabled={!enabled || busy || ["downloaded", "installed"].includes(phase)} onClick={() => void updates?.check()}>{phase === "checking" ? "Prüfen …" : "Nach Updates suchen"}</Button>
    </div>}>
      {details && <>
        {updates?.error && <p role="alert">{updates.error}</p>}
        {phase === "downloading" && <progress className="desktop-update-progress" aria-label="Update herunterladen" value={updates?.total ? updates.downloaded : undefined} max={updates?.total ?? undefined} />}
        {updates?.checkedAt && <p className="settings-meta">Zuletzt geprüft: {new Date(updates.checkedAt).toLocaleString("de-DE")}</p>}
        {updates?.releases.length ? <ReleaseHistory releases={updates.releases} /> : updates?.notes && <pre className="studio-code">{updates.notes}</pre>}
      </>}
    </SettingsRow>
    {BUNDLED_RELEASES.length > 0 && <SettingsRow title="Was ist neu" description="Neuerungen dieser und früherer Versionen.">
      <MotionDisclosure title="Versionen anzeigen" lazy><ReleaseHistory releases={BUNDLED_RELEASES} /></MotionDisclosure>
    </SettingsRow>}
  </SettingsGroup>;
}
