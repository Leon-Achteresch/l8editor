import { useEffect, useRef } from "react";
import type { StudioComposerMenuProps } from "./types/composer-menu";

export function StudioComposerMenu({ id, options, selected, empty, onPick, onHover }: StudioComposerMenuProps) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector("[aria-selected=true]")?.scrollIntoView?.({ block: "nearest" }); }, [selected]);
  return <div ref={list} id={id} className="studio-menu" role="listbox" aria-label="Vorschläge">
    {options.length === 0 && <p>{empty}</p>}
    {options.map((option, index) => <div key={option.key} className="studio-menu-row">
      {option.group !== options[index - 1]?.group && <span className="studio-menu-group" aria-hidden="true">{option.group}</span>}
      <div id={`${id}-${index}`} role="option" aria-selected={index === selected} className="studio-menu-option"
        onPointerMove={() => { if (index !== selected) onHover(index); }} onPointerDown={(event) => { event.preventDefault(); onPick(option); }}>
        {option.icon}<span>{option.label}</span>{option.detail && <small>{option.detail}</small>}
      </div>
    </div>)}
  </div>;
}
