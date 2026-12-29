import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Checkbox } from "@/components/ui/checkbox";
import { Illustration } from "@/components/illustration/Illustration";
import { Input } from "@/components/ui/input";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { outputPathInput } from "../lib/output-path";
import { windowsOutputFilenameError } from "../lib/windows-output-filename-error";
import { useQueueDestinations } from "./hooks/use-queue-destinations";
import { useRenderQueue } from "./hooks/use-render-queue";
import { useProjectFolderOutputs } from "./hooks/use-project-folder-outputs";
import { ProjectFolderOutputPreview } from "./ProjectFolderOutputPreview";
import { RenderQueueItemMenu } from "./RenderQueueItemMenu";
import { DeliveryProfiles } from "./DeliveryProfiles";
import { keptOutputText } from "../export/lib/kept-output-text";
import type { RenderQueuePanelProps } from "./types/workspace";

export function RenderQueuePanel({ comp, busy, execute, revision = 0, active }: RenderQueuePanelProps) {
  const [path, setPath] = useState("");
  const outputPath = outputPathInput(path);
  const pathError = windowsOutputFilenameError(outputPath);
  const pathErrorId = useId();
  const { queue, pending, error, run, moveOutputs } = useRenderQueue({ comp, busy, execute, revision, active });
  const destinations = useQueueDestinations(queue.data?.items ?? [], moveOutputs);
  const [folderMode, setFolderMode] = useState(false);
  const disabled = busy || pending || Boolean(queue.data?.rendering);
  const profileTarget=destinations.selected.length===1?queue.data?.items.find(item=>item.id===destinations.selected[0]):undefined;
  const folderPreview = useProjectFolderOutputs({ enabled: folderMode && active !== false && Boolean(comp), busy: disabled, root: destinations.folder,
    selected: destinations.selected, revision, comp: comp?.id, sources: queue.data?.items ?? [] });
  return <section className="render-queue-panel" aria-label="Renderliste">
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (disabled || !comp || !outputPath || pathError) return;
      if (await run("renderQueue.add", { comp: comp.id, output: outputPath })) setPath("");
    }}><label>Ausgabe<Input data-studio-control="field" aria-label="Render-Ausgabepfad" aria-invalid={Boolean(pathError)} aria-describedby={pathError ? pathErrorId : undefined} value={path} placeholder="/…/film.mp4" onChange={(event) => setPath(event.target.value)} disabled={disabled || !comp} /></label>
      <Button variant="secondary" size="sm" type="submit" disabled={disabled || !comp || !outputPath || Boolean(pathError)}>Zur Renderliste</Button>
      {queue.data?.rendering ? <Button variant="secondary" size="sm" type="button" disabled={busy || pending} onClick={() => { void run("renderQueue.stop", {}); }}>Stoppen</Button>
        : <Button variant="secondary" size="sm" type="button" disabled={disabled || !queue.data?.items.some((item) => item.status === "Queued" || item.statusLabel === "Wartet")} onClick={() => { void run("renderQueue.render", { wait: false }); }}>Rendern</Button>}
    </form>
    {pathError && <p role="alert" className="studio-error" id={pathErrorId}>{pathError}</p>}
    <form onSubmit={(event) => { event.preventDefault(); if (disabled) return; if (folderMode) folderPreview.preview(); else void destinations.submit(); }}>
      <label>Zielordner<Input aria-label="Zielordner für gewählte Renderaufträge" value={destinations.folder} onChange={(event) => { folderPreview.invalidate(); destinations.setFolder(event.target.value); }} disabled={disabled} placeholder="/…/Lieferung" /></label>
      <Button variant="secondary" size="sm" type="submit" disabled={disabled || folderPreview.pending || (folderMode ? !destinations.selected.length || !destinations.folder.trim() : !destinations.preview.length)}>{folderMode ? `Ordnerziele prüfen (${destinations.selected.length})` : `Ausgabeziele übernehmen (${destinations.selected.length})`}</Button>
      <label className="studio-confirm render-queue-folder-mode"><Checkbox checked={folderMode} onCheckedChange={value => { folderPreview.invalidate(); setFolderMode(value === true); }} disabled={disabled} />Projektordner spiegeln</label>
    </form>
    {folderMode && <ProjectFolderOutputPreview data={folderPreview.data} pending={folderPreview.pending} error={folderPreview.error} onApply={async data=>{
      if(disabled || folderPreview.data!==data)return false;
      const success=await run("renderQueue.applyProjectFolders",{preview:data,freezeNames:true});
      if(success){folderPreview.invalidate();destinations.clearSelection();}
      return success;
    }}/>}
    {!folderMode && destinations.error && <p role="alert" className="studio-error">{destinations.error}</p>}
    {!folderMode && !!destinations.preview.length && <MotionDisclosure className="render-queue-disclosure" title="Neue Hauptausgaben prüfen"><ul>{destinations.preview.map(output => <li key={output.item}>{output.path}</li>)}</ul><p>Weitere Ausgabemodule bleiben unverändert.</p></MotionDisclosure>}
    {error && <p role="alert" className="studio-error">{error}</p>}
    <DeliveryProfiles target={profileTarget?{id:profileTarget.id,name:profileTarget.compName??String(profileTarget.id)}:undefined} revision={revision} disabled={disabled||active===false} run={run}/>
    {queue.isLoading && <p role="status" className="studio-note">Renderliste wird geladen …</p>}
    {queue.isError && <p role="alert" className="studio-error">{queue.error.message}<Button variant="secondary" size="sm" onClick={() => { void queue.refetch(); }}>Erneut laden</Button></p>}
    <table className="studio-table"><thead><tr><th scope="col"><Checkbox
        aria-label={destinations.allSelected ? "Auswahl aller Renderaufträge aufheben" : "Alle Renderaufträge auswählen"}
        checked={destinations.partiallySelected ? "indeterminate" : destinations.allSelected}
        disabled={disabled || !queue.data?.items.length}
        onCheckedChange={value => { folderPreview.invalidate(); destinations.toggleAll(value === true); }}
      /></th><th>#</th><th>Komposition</th><th>Status</th><th>Rendereinstellungen</th><th>Ausgabemodul</th><th>Ausgabe</th><th><span className="sr-only">Aktionen</span></th></tr></thead>
      <tbody>{queue.data?.items.map((item, index) => <tr key={item.id}><td><Checkbox aria-label={`Renderauftrag ${item.compName ?? item.id} auswählen`} checked={destinations.selectedIds.has(item.id)} onCheckedChange={value => { folderPreview.invalidate(); destinations.toggle(item.id, value === true); }} disabled={disabled} /></td><td>{index + 1}</td><td>{item.compName}</td><td>{item.statusLabel}</td><td>{item.renderSettingsSummary}</td><td>{item.outputModuleSummary}{item.extraOutputs.map((output, index) => <div key={index}>{output.summary}</div>)}</td><td>{item.outputPath ?? "Nicht festgelegt"}{item.extraOutputs.map((output, index) => <div key={index}>{output.outputPath}</div>)}{item.failure && <p role="alert" className="studio-error">{item.failure}</p>}{item.keptOutputs.map(kept => <p key={kept.path} role="status" title={kept.path}>{keptOutputText(kept)}</p>)}</td><td><RenderQueueItemMenu name={item.compName ?? String(index + 1)} disabled={disabled} status={item.status}
        onSetQueued={render => { void run("renderQueue.setRender", { item: item.id, render }); }} onRetry={() => { void run("renderQueue.setRender", { item: item.id, render: true }, true); }} onRemove={() => { void run("renderQueue.remove", { item: item.id }); }} /></td></tr>)}</tbody></table>
    {!queue.isLoading && !queue.isError && !queue.data?.items.length && <div className="render-queue-empty"><Illustration name="render-queue" size={64} /><p>Keine Komposition in der Renderliste.</p></div>}
  </section>;
}
