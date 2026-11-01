import { MotionInput } from "@/components/interaction/MotionInput";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { loadRenderQueue } from "./lib/render-queue";
import type { RenderQueuePanelProps } from "./types/workspace";

export function RenderQueuePanel({ comp, busy, execute, revision = 0 }: RenderQueuePanelProps) {
  const [path, setPath] = useState("");
  const queue = useQuery({ queryKey: ["engine", "render-queue", revision], queryFn: loadRenderQueue, enabled: Boolean(comp), retry: false, refetchInterval: (query) => query.state.data?.rendering ? 400 : false });
  return <section className="render-queue-panel" aria-label="Renderliste">
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (busy || !comp || !path.trim()) return;
      if (await execute("renderQueue.add", { comp: comp.id, output: path.trim() })) await queue.refetch();
    }}><label>Ausgabe<MotionInput aria-label="Render-Ausgabepfad" value={path} placeholder="/…/film.mp4" onChange={(event) => setPath(event.target.value)} disabled={busy || !comp} /></label>
      <Button variant="secondary" size="sm" type="submit" disabled={busy || !comp || !path.trim()}>Zur Renderliste</Button>
      <Button variant="secondary" size="sm" type="button" disabled={busy || queue.data?.rendering || !queue.data?.items.some((item) => item.status === "Queued" || item.statusLabel === "Wartet")} onClick={async () => { if (await execute("renderQueue.render", { wait: false })) await queue.refetch(); }}>Rendern</Button>
    </form>
    {queue.isLoading && <p role="status">Renderliste wird geladen …</p>}
    {queue.isError && <p role="alert">{queue.error.message}<Button variant="secondary" size="sm" onClick={() => { void queue.refetch(); }}>Erneut laden</Button></p>}
    <table><thead><tr><th>#</th><th>Komposition</th><th>Status</th><th>Rendereinstellungen</th><th>Ausgabemodul</th><th>Ausgabe</th></tr></thead>
      <tbody>{queue.data?.items.map((item, index) => <tr key={item.id}><td>{index + 1}</td><td>{item.compName}</td><td>{item.statusLabel}</td><td>{item.renderSettingsSummary}</td><td>{item.outputModuleSummary}{item.extraOutputs.map((output, index) => <div key={index}>{output.summary}</div>)}</td><td>{item.outputPath ?? "Nicht festgelegt"}{item.extraOutputs.map((output, index) => <div key={index}>{output.outputPath}</div>)}{item.failure && <p role="alert">{item.failure}</p>}</td></tr>)}</tbody></table>
    {!queue.isLoading && !queue.isError && !queue.data?.items.length && <p className="render-queue-empty">Keine Komposition in der Renderliste.</p>}
  </section>;
}
