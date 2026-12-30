import { Pin, PinOff } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { GuideProfilesPopover } from "./guides/GuideProfilesPopover";
import type { ViewerHeadingProps } from "./types/composition-viewer";
import "./viewer-heading.css";

export function ViewerHeading({ comp, pin, busy, execute, generation, revision, title }: ViewerHeadingProps) {
  return <div className="composition-heading">
    {pin && pin.comp !== comp?.id ? <div className="viewer-context" aria-live="polite">
      <div><small>Vorschau</small><h2 title={pin.name}>{pin.name}</h2></div>
      <div><small>Bearbeitung</small><p title={comp?.name}>{comp?.name ?? "Keine Komposition"}</p></div>
    </div> : <>
      {title ?? <h2 title={comp?.name}>{comp?.name ?? "Komposition"}</h2>}
      <span>{comp ? `${comp.width} × ${comp.height} · ${Number(comp.frameRate.toFixed(2))} fps` : "Vorschau"}</span>
      {comp && execute && <GuideProfilesPopover key={`${generation}:${comp.id}`} target={comp} generation={generation} revision={revision} busy={busy} execute={execute} />}
    </>}
    {execute && (pin || comp) && <IconButton
      className="viewer-pin"
      icon={pin ? <PinOff size={13} /> : <Pin size={13} />}
      title={pin ? "Vorschau lösen" : "Vorschau anheften"}
      tooltip={pin ? "Vorschau folgt wieder der Bearbeitung" : "Diese Komposition beim Wechsel sichtbar halten"}
      variant={pin ? "secondary" : "ghost"}
      disabled={busy}
      onClick={() => {
        if (pin) void execute("view.closeLockedViewer");
        else if (comp) void execute("view.splitLockedViewer", { comp: comp.id, view: "activeCamera" });
      }}
    />}
  </div>;
}
