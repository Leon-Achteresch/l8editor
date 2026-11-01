import { Activity, ArrowLeft, SlidersHorizontal, RefreshCw } from "lucide-react";
import type { SettingsLayoutProps } from "./types/settings-layout";
import "./preferences.css";

export function SettingsLayout({ title, description, section, children }: SettingsLayoutProps) {
  return <div className="preferences-page">
    <aside className="preferences-sidebar">
      <a className="preferences-back" href="#/"><ArrowLeft size={15} />Zum Editor</a>
      <div className="preferences-identity"><SlidersHorizontal size={22} /><h1>Einstellungen</h1></div>
      <nav aria-label="Einstellungsbereiche">
        <a href="#/settings/desktop" aria-current={section === "desktop" ? "page" : undefined}><RefreshCw size={16} />App & Updates</a>
        <a href="#/settings/health" aria-current={section === "health" ? "page" : undefined}><Activity size={16} />Systemstatus</a>
      </nav>
      <p className="preferences-sidebar-note">Dein Studio.<br />So, wie du arbeitest.</p>
    </aside>
    <section className="preferences-main" aria-labelledby="preferences-title">
      <header className="preferences-heading"><span className="settings-eyebrow">L8 STUDIO / EINSTELLUNGEN</span><h2 id="preferences-title">{title}</h2><p>{description}</p></header>
      {children}
    </section>
  </div>;
}
