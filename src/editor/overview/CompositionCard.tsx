import { ArrowUpRight, Film } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectThumbnail } from "../project/ProjectThumbnail";
import type { CompositionCardProps } from "./types/composition-card";

export function CompositionCard({ item, active, disabled, onOpen }: CompositionCardProps) {
  return <li>
    <Button className="studio-composition-card" variant="outline" disabled={disabled} onClick={onOpen} aria-label={`${item.name} öffnen`}>
      <span className="studio-composition-preview">
        <ProjectThumbnail item={item} />
        {active && <span className="studio-current-badge">Im Editor</span>}
        <span className="studio-card-open"><ArrowUpRight size={18} aria-hidden="true" /></span>
      </span>
      <span className="studio-composition-caption">
        <span className="studio-composition-name"><Film size={16} aria-hidden="true" /><strong>{item.name}</strong></span>
        <span className="studio-composition-meta">
          <span>{item.size?.join(" × ") ?? "Komposition"}</span>
          <span>{item.duration !== undefined ? `${Number(item.duration.toFixed(2))} s` : ""}{item.frameRate ? ` · ${Number(item.frameRate.toFixed(2))} fps` : ""}</span>
        </span>
      </span>
    </Button>
  </li>;
}
