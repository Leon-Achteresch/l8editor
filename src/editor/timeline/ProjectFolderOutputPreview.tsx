import type { ProjectFolderOutputPreviewProps } from "./types/project-folder-outputs";
import { ProjectFolderOutputApply } from "./ProjectFolderOutputApply";

export function ProjectFolderOutputPreview({data,pending,error,onApply}:ProjectFolderOutputPreviewProps) {
  return <div className="render-queue-folder-preview" aria-label="Projektordner-Vorschau">
    <p className="studio-note">Hauptausgaben prüfen, dann bewusst übernehmen. Beim Prüfen werden keine Ordner erstellt.</p>
    {pending && <p role="status" className="studio-note">Ordnerziele werden geprüft …</p>}
    {error && <p role="alert" className="studio-error">{error.message}</p>}
    {data && <><ul>{data.items.map(item => <li key={item.item}><strong>{item.compName} · {item.relativeFolder || "Projektwurzel"}</strong><span>Vorlage: {item.template}</span><span>Aktuell: {item.before}</span><span>Vorschlag: {item.path}</span>{item.outputs.filter(path => path !== item.path).map(path => <span key={path}>Aufgelöst: {path}</span>)}</li>)}</ul><p>Zusatzmodule bleiben unverändert und werden auf Kollisionen mitgeprüft. Neue Ordner erst beim Rendern; vorhandene Dateien werden nicht überschrieben. Rückgängig setzt Ziele zurück; bereits geschriebene Dateien bleiben auch bei Fehler oder Stopp erhalten.</p><ProjectFolderOutputApply data={data} onApply={onApply}/></>}
  </div>;
}
