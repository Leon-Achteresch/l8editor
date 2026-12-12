import { FileSearch } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import type { RelinkMissingEntryProps } from "./types/relink";

export function RelinkMissingEntry({ media, link, result, disabled, onChoose }: RelinkMissingEntryProps) {
  const status = link ?? (result?.status === "ambiguous" ? "Mehrere Treffer, bitte wählen" : result ? "Nicht gefunden" : media.path);
  return (
    <li className="relink-entry">
      <div className="relink-entry-text">
        <span className="relink-entry-name">{media.name}</span>
        <span className={link ? "relink-entry-link" : "relink-entry-path"}>{link ? `→ ${status}` : status}</span>
      </div>
      <IconButton icon={<FileSearch />} title="Datei wählen" tooltip={`Datei für ${media.name} wählen`} size="icon-sm" disabled={disabled} onClick={onChoose} />
    </li>
  );
}
