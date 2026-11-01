import { Activity, ArrowUpRight, Radio } from "lucide-react";
import { BackendIndicator } from "@/convex/backend-indicator";
import { SettingsLayout } from "@/features/preferences/settings-layout";
import { RuntimeStatus } from "./runtime-status";
import "./health-page.css";

export function HealthPage() {
  return <SettingsLayout section="health" title="Alles im Blick." description="Verbindungen und App-Umgebung deines Studios.">
    <section className="health-connection" aria-labelledby="convex-health-title">
      <div className="health-section-heading"><span className="health-service-icon"><Radio size={20} aria-hidden="true" /></span><div><span className="settings-eyebrow">VERBINDUNG</span><h2 id="convex-health-title">Convex Backend</h2></div></div>
      <div className="health-live-status"><Activity size={16} aria-hidden="true" /><BackendIndicator /></div>
      <p className="health-description">Verbindungsstatus und Erreichbarkeit werden automatisch geprüft.</p>
    </section>
    <RuntimeStatus />
    <a className="health-update-link" href="#/settings/desktop"><span>App & Updates<small>Design, Version und Desktop-Funktionen</small></span><ArrowUpRight size={17} aria-hidden="true" /></a>
  </SettingsLayout>;
}
