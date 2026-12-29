import { Button } from "@/components/ui/button";
import { useBackupRequest } from "@/stores/backup-request-store";
import { errorMessage } from "@/lib/error-message";
import { SettingRow } from "./setting-row";
import { useBackups } from "./hooks/use-backups";
import { formatBytes } from "./lib/format-bytes";

export function BackupList() {
  const { data, error } = useBackups();
  const request = useBackupRequest((state) => state.request);
  const open = (path: string) => {
    request({ path, project: data?.project ?? null });
    window.location.hash = "/";
  };
  const description = error ? <span role="alert">{errorMessage(error, "Sicherungen konnten nicht gelesen werden.")}</span>
    : data && !data.items.length ? "Noch keine. Die erste entsteht, sobald du etwas änderst und der Abstand erreicht ist." : data?.folder ?? undefined;
  return <SettingRow id="backup.list" description={description}>
    {data && data.items.length > 0 && <ul className="settings-list">
      {data.items.map((backup) => {
        const when = new Date(backup.savedAt).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
        return <li key={backup.path}><span>{when}{backup.beforeSession && " · vor gemeinsamer Sitzung"}</span><span className="settings-value">{formatBytes(backup.bytes)}</span>
          <Button variant="secondary" size="sm" aria-label={`Sicherung vom ${when} öffnen`} onClick={() => open(backup.path)}>Öffnen</Button></li>;
      })}
    </ul>}
  </SettingRow>;
}
