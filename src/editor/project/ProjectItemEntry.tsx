import { ChevronDown, ChevronRight, Folder } from "lucide-react";
import { Button } from "@/components/ui/button";
import { layerLabelColor } from "../timeline/lib/layer-label";
import { projectItemName } from "./lib/project-item-name";
import { ProjectThumbnail } from "./ProjectThumbnail";
import type { ProjectItemEntryProps } from "./types/project-item-entry";

export function ProjectItemEntry({ row, expanded, selected, buttonRef, onSelect, onOpen, onFolderKey, virtual }: ProjectItemEntryProps) {
  const { item, depth, folderPath } = row;
  const name = projectItemName(item);
  const folder = item.type === "Folder";
  const searching = folderPath !== undefined;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const pathLabel = folderPath ?? "Ordner unbekannt";
  const usage = !folder && item.usageCount !== undefined
    ? `${item.usageCount} direkte Ebenenverwendung${item.usageCount === 1 ? "" : "en"}` : undefined;
  const proxy = item.proxy ? (item.proxy.enabled ? "Proxy aktiv" : "Proxy vorhanden, Original aktiv") : undefined;
  const description = [usage, proxy].filter(Boolean).join(" · ") || undefined;
  return <li ref={virtual?.measure} data-index={virtual?.index}
    aria-posinset={virtual && virtual.index + 1} aria-setsize={virtual?.count}
    style={virtual && { transform: `translateY(${virtual.offset}px)` }}>
    <Button variant="ghost" ref={buttonRef} tabIndex={virtual && !selected ? -1 : undefined} aria-pressed={selected} aria-expanded={folder && !searching ? expanded : undefined}
      aria-label={searching ? `${name} · ${pathLabel}` : name} aria-description={description}
      className={searching ? "project-search-result" : undefined} style={{ paddingLeft: 6 + depth * 12 }}
      onClick={onSelect} onDoubleClick={onOpen} onKeyDown={event => {
        if (!searching && (event.key === "ArrowLeft" || event.key === "ArrowRight")
          && !event.defaultPrevented && !event.nativeEvent.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          onFolderKey(item, event.key);
          return;
        }
        if (event.key === "Enter" && onOpen) {
          event.preventDefault();
          onOpen();
        }
      }}>
      {folder ? <span className="project-item-folder">
        {!searching && <Chevron size={11} aria-hidden="true" />}<Folder size={13} aria-hidden="true" />
      </span> : <ProjectThumbnail item={item} />}
      <span className="project-item-label">
        <span className="project-item-name">{name}</span>
        {searching && <span className="project-item-path" title={pathLabel}>{pathLabel}</span>}
      </span>
      {proxy && <span className="project-item-proxy" data-enabled={item.proxy?.enabled || undefined} title={proxy}>P</span>}
      {usage && <span className="project-item-usage" aria-label={usage}
        title="Direkte Ebenenverwendungen im gesamten Projekt; keine Prüfung von Expressions oder Sichtbarkeit.">{item.usageCount}×</span>}
      <i aria-hidden="true" style={{ background: layerLabelColor(item.label, item.type) }} />
    </Button>
  </li>;
}
