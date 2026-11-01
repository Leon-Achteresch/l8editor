import { Activity, ArrowLeft, RefreshCw } from "lucide-react";
import { motion } from "motion/react";
import { SelectionIndicator } from "@/components/motion/selection-indicator";
import { EASE_OUT } from "@/lib/ease";
import type { SettingsLayoutProps } from "./types/settings-layout";
import "./preferences.css";

const SECTIONS = [
  { id: "desktop", href: "#/settings/desktop", label: "App & Updates", icon: RefreshCw },
  { id: "health", href: "#/settings/health", label: "Systemstatus", icon: Activity },
] as const;

export function SettingsLayout({ title, description, section, children }: SettingsLayoutProps) {
  return <div className="preferences-page">
    <aside className="preferences-sidebar">
      <a className="preferences-back" href="#/"><ArrowLeft size={14} aria-hidden="true" />Zum Editor</a>
      <h1>Einstellungen</h1>
      <nav aria-label="Einstellungsbereiche">
        {SECTIONS.map(({ id, href, label, icon: Icon }) => <a key={id} href={href} aria-current={section === id ? "page" : undefined}>{section === id && <SelectionIndicator layoutId="settings-section" />}<Icon size={14} strokeWidth={1.75} aria-hidden="true" />{label}</a>)}
      </nav>
    </aside>
    <motion.section className="preferences-main" aria-labelledby="preferences-title" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: EASE_OUT }}>
      <header className="preferences-heading"><h2 id="preferences-title">{title}</h2><p>{description}</p></header>
      {children}
    </motion.section>
  </div>;
}
