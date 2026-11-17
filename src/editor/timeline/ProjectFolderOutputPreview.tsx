import type { ProjectFolderOutputPreviewProps } from "./types/project-folder-outputs";

export function ProjectFolderOutputPreview({data,pending,error}:ProjectFolderOutputPreviewProps) {
  return <div className="render-queue-folder-preview" aria-label="Projektordner-Vorschau">
    <p>Nur Vorschau der Hauptausgaben. Ziele und Vorlagen bleiben unverändert; keine Ordner werden erstellt.</p>
    {pending && <p role="status">Ordnerziele werden geprüft …</p>}
    {error && <p role="alert">{error.message}</p>}
    {data && <><ul>{data.items.map(item => <li key={item.item}><strong>{item.compName} · {item.relativeFolder || "Projektwurzel"}</strong><span>Aktuell: {item.before}</span><span>Vorschlag: {item.path}</span>{item.outputs.filter(path => path !== item.path).map(path => <span key={path}>Aufgelöst: {path}</span>)}</li>)}</ul><p>Zusatzmodule bleiben an ihren bisherigen Zielen und werden auf Kollisionen mitgeprüft. Keine Schreib- oder Überschreibfreigabe.</p></>}
  </div>;
}
