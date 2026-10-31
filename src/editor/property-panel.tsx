import { PropertyGroup } from "./property-group";
import type { PropertyPanelProps } from "./types/properties";

export function PropertyPanel({ tree, context, name }: PropertyPanelProps) {
  return <section className="property-panel" aria-label="Ebeneneigenschaften">
    <h2>Eigenschaften <span>{name}</span></h2>
    {!tree || !context ? <p className="muted">Wähle eine Ebene in der Timeline, um ihre Eigenschaften und Keyframes zu bearbeiten.</p>
      : <><p className="muted">Werte bei {context.time.toFixed(3)} s. Änderungen an animierten Werten setzen einen Keyframe.</p><PropertyGroup key={`${context.comp}:${context.layer}`} group={tree} context={context} /></>}
  </section>;
}
