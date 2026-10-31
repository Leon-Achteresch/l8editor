import { Files, PanelsTopLeft, ShieldCheck } from "lucide-react";
import { useDesktopInfo } from "./hooks/use-desktop-info";

export function NativeSettings() {
  const { data: info } = useDesktopInfo();
  if (!info) return null;
  return <section className="desktop-settings" aria-labelledby="desktop-features-title">
    <h2 id="desktop-features-title">Desktop</h2>
    <ul className="desktop-features">
      <li><Files size={15} aria-hidden="true" />Dateidialoge & Drag-and-drop</li>
      <li><PanelsTopLeft size={15} aria-hidden="true" />Fensterzustand wird gespeichert</li>
      <li><ShieldCheck size={15} aria-hidden="true" />Schutz ungespeicherter Projekte</li>
    </ul>
  </section>;
}
