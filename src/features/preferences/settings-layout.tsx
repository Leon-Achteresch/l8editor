import { Activity, BadgeCheck, Plug, RefreshCw } from "lucide-react";
import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { SelectionIndicator } from "@/components/motion/selection-indicator";
import type { SettingsLayoutProps } from "./types/settings-layout";
import "./preferences.css";

const SECTIONS = [
  { id: "desktop", href: "#/settings/desktop", label: "App & Updates", icon: RefreshCw },
  { id: "mcp", href: "#/settings/mcp", label: "MCP", icon: Plug },
  { id: "license", href: "#/settings/license", label: "Lizenz", icon: BadgeCheck },
  { id: "health", href: "#/settings/health", label: "Systemstatus", icon: Activity },
] as const;

export function SettingsLayout({ title, description, section, children }: SettingsLayoutProps) {
  const { reveal } = useMotionFeedback();
  return <div className="preferences-page">
    <section className="preferences-window" aria-labelledby="preferences-window-title">
      <header className="preferences-window-heading">
        <h1 id="preferences-window-title">Einstellungen</h1>
        <Button asChild variant="ghost" size="sm"><a href="#/">Zum Editor</a></Button>
      </header>
      <nav aria-label="Einstellungsbereiche">
        {SECTIONS.map(({ id, href, label, icon: Icon }) => <a key={id} href={href} aria-current={section === id ? "page" : undefined}>{section === id && <SelectionIndicator layoutId="settings-section" />}<Icon size={14} strokeWidth={1.75} aria-hidden="true" />{label}</a>)}
      </nav>
      <m.section {...reveal} key={section} className="preferences-main" aria-labelledby="preferences-title">
        <header className="sr-only"><h2 id="preferences-title">{title}</h2><p>{description}</p></header>
        {children}
      </m.section>
    </section>
  </div>;
}
