import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { plural, targetName } from "./lib/text-replace-view";
import type { TextReplaceSkippedProps } from "./types/text-replace";

export function TextReplaceSkipped({ search }: TextReplaceSkippedProps) {
  if (!search.unsupported.length) return null;
  return <MotionDisclosure className="text-replace-skipped" title={`${plural(search.unsupported.length,"Textebene","Textebenen")} ausgelassen`}>
    <p className="text-replace-hint">Nicht durchsucht, Trefferzahl unbekannt.</p>
    <ul>{search.unsupported.map(item=><li key={`${item.comp}:${item.layer}`}>
      <span className="text-replace-name">{targetName(item)}</span>
      <span className="text-replace-reason">{item.reason}</span>
    </li>)}</ul>
  </MotionDisclosure>;
}
