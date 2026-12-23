import { HandoverList } from "./HandoverList";
import { fontLabel, formatBytes, formatCount } from "./lib/handover-format";
import type { HandoverContentsProps } from "./types/handover";

export function HandoverContents({ contents, unused = 0 }: HandoverContentsProps) {
  return <div className="handover-contents">
    <p className="handover-size">
      <strong>{formatBytes(contents.bytes)}</strong>
      <span>{contents.files ? formatCount(contents.files, "Datei", "Dateien") : "Ohne Mediendateien"}{unused > 0 && ` · ${formatCount(unused, "unbenutztes Medium", "unbenutzte Medien")} weggelassen`}</span>
    </p>
    <HandoverList title="Fehlende Dateien" entries={contents.missing} />
    <HandoverList title="Schriften nicht enthalten" entries={contents.fonts.map(fontLabel)} />
  </div>;
}
