import { Circle, Crosshair, Hand, MousePointer2, Square, Type } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";

const TOOLS = [{ icon: MousePointer2, title: "Auswählen" }, { icon: Hand, title: "Hand" }, { icon: Type, title: "Text" }, { icon: Square, title: "Rechteck" }, { icon: Circle, title: "Ellipse" }, { icon: Crosshair, title: "Bewegung verfolgen" }];

export function EditorToolsPlaceholder() {
  return <div className="canvas-toolbar canvas-toolbar-empty" role="toolbar" aria-label="Vorschau-Werkzeuge">{TOOLS.map(({ icon: Icon, title }) => <IconButton key={title} icon={<Icon size={15} />} title={title} tooltip="Zuerst eine Komposition öffnen" disabled />)}</div>;
}
