import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MotionInput } from "@/components/interaction/MotionInput";
import { MotionButton } from "@/components/interaction/MotionButton";
import { loadRenderQueue } from "./lib/render-queue";
import type { RenderQueuePanelProps } from "./types/workspace";

export function RenderQueuePanel({ comp, busy, execute, revision = 0 }: RenderQueuePanelProps) {
  const [path, setPath] = useState("");
  const queue = useQuery({ queryKey: ["engine", "render-queue", revision], queryFn: loadRenderQueue, enabled: Boolean(comp), retry: false });
  return <section className="render-queue-panel" aria-label="Renderliste">
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (busy || !comp || !path.trim()) return;
      if (await execute("renderQueue.add", { comp: comp.id, output: path.trim() })) await queue.refetch();
    }}><label>Ausgabe<MotionInput aria-label="Render-Ausgabepfad" value={path} placeholder="/…/film.mp4" onChange={(event) => setPath(event.target.value)} disabled={busy || !comp} /></label>
      <MotionButton size="small" type="submit" disabled={busy || !comp || !path.trim()}>Zur Renderliste</MotionButton>
      <MotionButton size="small" type="button" disabled={busy || !queue.data?.items.length} onClick={async () => { if (await execute("renderQueue.render", { wait: true })) await queue.refetch(); }}>Rendern</MotionButton>
    </form>
    {queue.isLoading && <p role="status">Renderliste wird geladen …</p>}
    {queue.isError && <p role="alert">{queue.error.message}<MotionButton size="small" onClick={() => { void queue.refetch(); }}>Erneut laden</MotionButton></p>}
    <table><thead><tr><th>#</th><th>Komposition</th><th>Status</th><th>Rendereinstellungen</th><th>Ausgabemodul</th><th>Ausgabe</th></tr></thead>
      <tbody>{queue.data?.items.map((item, index) => <tr key={item.id}><td>{index + 1}</td><td>{item.compName}</td><td>{item.statusLabel}</td><td>{item.renderSettingsSummary}</td><td>{item.outputModuleSummary}</td><td>{item.outputPath ?? "Nicht festgelegt"}</td></tr>)}</tbody></table>
    {!queue.isLoading && !queue.isError && !queue.data?.items.length && <p className="render-queue-empty">Keine Komposition in der Renderliste.</p>}
  </section>;
}
