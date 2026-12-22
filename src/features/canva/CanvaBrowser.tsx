import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { CanvaCredentialsForm } from "./CanvaCredentialsForm";
import { useCanvaBrowser } from "./hooks/use-canva-browser";
import { cancelCanvaConnect } from "./lib/canva-api";
import type { CanvaBrowserProps } from "./types/canva";

const TASK_STATUS = { import: "Export und Import laufen …", portal: "Canva wird geöffnet …", connect: "Anmeldung im Browser abschließen …", configure: "Zugangsdaten werden gespeichert …", disconnect: "Verbindung wird getrennt …", forget: "Zugangsdaten werden entfernt …" };

export function CanvaBrowser(props: CanvaBrowserProps) {
  const { status, designs, search, setSearch, format, setFormat, task } = useCanvaBrowser(props);
  const pending = task.isPending || props.busy;
  const connecting = task.isPending && task.variables.kind === "connect";
  const connection = status.data;
  return <div className="studio-form">
    {status.isPending && <p role="status" className="studio-note">Verbindung wird geladen …</p>}
    {status.isError && <div role="alert" className="studio-error studio-actions"><p>{status.error.message}</p><Button variant="secondary" size="sm" onClick={() => void status.refetch()}>Erneut laden</Button></div>}
    {connection && !connection.configured && <CanvaCredentialsForm redirectUri={connection.redirectUri} pending={pending} onSave={(clientId, clientSecret) => task.mutate({ kind: "configure", clientId, clientSecret })} onOpenPortal={() => task.mutate({ kind: "portal" })} />}
    {connection?.configured && <div className="canva-connection">
      <span>{connection.connected ? "Canva verbunden" : "Eigene Canva-Designs importieren"}</span>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => task.mutate({ kind: "forget" })}>Zugangsdaten entfernen</Button>
      {connecting
        ? <Button size="sm" variant="secondary" onClick={cancelCanvaConnect}>Abbrechen</Button>
        : <Button size="sm" variant={connection.connected ? "secondary" : "default"} disabled={pending} onClick={() => task.mutate({ kind: connection.connected ? "disconnect" : "connect" })}>{connection.connected ? "Trennen" : "Canva verbinden"}</Button>}
    </div>}
    {connection?.connected && <>
      <div className="canva-filters"><Input aria-label="Canva-Designs suchen" placeholder="Designs suchen" value={search} onChange={event => setSearch(event.target.value)} /><StudioSelect aria-label="Canva-Exportformat" value={format} options={[{ value: "png", label: "PNG · Bild" }, { value: "mp4", label: "MP4 · Video" }, { value: "pdf", label: "PDF · Dokument" }]} onValueChange={value => { if (value === "png" || value === "mp4" || value === "pdf") setFormat(value); }} /></div>
      {designs.isPending && <p role="status" className="studio-note">Designs werden geladen …</p>}
      {designs.isError && <div role="alert" className="studio-error studio-actions"><p>{designs.error.message}</p><Button variant="secondary" size="sm" onClick={() => void designs.refetch()}>Erneut laden</Button></div>}
      {designs.data && !designs.data.pages.some(page => page.items.length) && <p className="studio-note">Keine Designs gefunden.</p>}
      <ul className="canva-designs">{designs.data?.pages.flatMap(page => page.items).map(item => <li key={item.id}>{item.thumbnail && <img src={item.thumbnail.url} alt="" loading="lazy" />}<span>{item.title || item.name || "Unbenannt"}</span><Button variant="secondary" size="sm" disabled={pending} onClick={() => task.mutate({ kind: "import", id: item.id })}>Importieren</Button></li>)}</ul>
      {designs.hasNextPage && <Button variant="ghost" disabled={designs.isFetchingNextPage} onClick={() => void designs.fetchNextPage()}>Mehr laden</Button>}
      <p className="studio-note">Designs werden als Medien importiert. Canva-Ebenen bleiben in Canva bearbeitbar.</p>
    </>}
    {task.isPending && <p role="status" className="studio-note">{TASK_STATUS[task.variables.kind]}</p>}
    {task.isError && <p role="alert" className="studio-error">{task.error.message}</p>}
    {task.isSuccess && <p role="status" className="studio-note">{task.data}</p>}
  </div>;
}
