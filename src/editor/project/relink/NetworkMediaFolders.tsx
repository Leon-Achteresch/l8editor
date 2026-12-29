import { Button } from "@/components/ui/button";
import { visibleText } from "@/lib/visible-text";
import { useNetworkMediaFolders } from "./hooks/use-network-media-folders";
import type { NetworkMediaFoldersProps } from "./types/relink";
import "./relink.css";

export function NetworkMediaFolders(props: NetworkMediaFoldersProps) {
  const { folders, status, error, pending, allow } = useNetworkMediaFolders(props);
  if (folders.length === 0 && !status) return null;
  return (
    <section className="relink" aria-label="Medien im Netzwerk">
      {folders.length > 0 && <p>Medien im Netzwerk werden erst gelesen, wenn du ihren Ordner für dieses Projekt zulässt. Danach dürfen auch KI und verbundene Programme in diesem Ordner und seinen Unterordnern lesen.</p>}
      {folders.length > 0 && <ul className="relink-list relink-folders">
        {folders.map(folder => (
          <li key={folder} className="relink-entry">
            <bdi className="relink-folder">{visibleText(folder)}</bdi>
            <Button variant="outline" size="sm" aria-label={`Ordner zulassen: ${visibleText(folder)}`} disabled={pending} onClick={() => allow(folder)}>Ordner zulassen</Button>
          </li>
        ))}
      </ul>}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
