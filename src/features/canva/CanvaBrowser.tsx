import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { useCanvaBrowser } from "./hooks/use-canva-browser";
import type { CanvaBrowserProps } from "./types/canva";

export function CanvaBrowser(props: CanvaBrowserProps) {
  const { native, authorizationUrl, status, designs, search, setSearch, format, setFormat, task } = useCanvaBrowser(props);
  const pending = task.isPending || props.busy;
  return <div className="canva-browser">
    {!status && <p role="status">Verbindung wird geladen …</p>}
    {status && !status.configured && <p>Canva muss zuerst im Backend eingerichtet werden.</p>}
    {status?.configured && <div className="flex items-center gap-3"><span>{status.connected ? "Canva verbunden" : "Eigene Canva-Designs importieren"}</span><Button size="sm" variant="secondary" disabled={pending} onClick={() => task.mutate({ kind: status.connected ? "disconnect" : "connect" })}>{status.connected ? "Trennen" : "Canva verbinden"}</Button></div>}
    {authorizationUrl && !status?.connected && <Button asChild variant="secondary"><a href={authorizationUrl} target="_blank" rel="noopener noreferrer" onClick={event => { if (native) { event.preventDefault(); task.mutate({ kind: "open" }); } }}>Anmeldung bei Canva öffnen</a></Button>}
    {status?.connected && <>
      <div className="flex flex-wrap gap-3"><Input aria-label="Canva-Designs suchen" placeholder="Designs suchen" value={search} onChange={event => setSearch(event.target.value)} /><StudioSelect aria-label="Canva-Exportformat" value={format} options={[{ value: "png", label: "PNG · Bild" }, { value: "mp4", label: "MP4 · Video" }, { value: "pdf", label: "PDF · Dokument" }]} onValueChange={value => { if (value === "png" || value === "mp4" || value === "pdf") setFormat(value); }} /></div>
      {designs.isPending && <p role="status">Designs werden geladen …</p>}
      {designs.isError && <div role="alert"><p>{designs.error.message}</p><Button variant="secondary" size="sm" onClick={() => void designs.refetch()}>Erneut laden</Button></div>}
      {designs.data && !designs.data.pages.some(page => page.items.length) && <p>Keine Designs gefunden.</p>}
      <ul className="canva-designs">{designs.data?.pages.flatMap(page => page.items).map(item => <li key={item.id}>{item.thumbnail && <img src={item.thumbnail.url} alt="" loading="lazy" />}<span>{item.title || item.name || "Unbenannt"}</span><Button variant="secondary" size="sm" disabled={pending} onClick={() => task.mutate({ kind: "import", id: item.id })}>Importieren</Button></li>)}</ul>
      {designs.hasNextPage && <Button variant="ghost" disabled={designs.isFetchingNextPage} onClick={() => void designs.fetchNextPage()}>Mehr laden</Button>}
      <p className="text-sm text-muted-foreground">Designs werden als Medien importiert. Canva-Ebenen bleiben in Canva bearbeitbar.</p>
    </>}
    {task.isPending && <p role="status">{task.variables.kind === "import" ? "Export und Import laufen …" : "Verbindung wird aktualisiert …"}</p>}
    {task.isError && <p role="alert">{task.error.message}</p>}
    {task.isSuccess && <p role="status">{task.data}</p>}
  </div>;
}
