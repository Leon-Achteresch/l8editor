import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { FocusedSettingContext } from "./lib/focused-setting-context";
import { hasResettableSettings } from "./lib/reset-settings";
import { SETTINGS_SECTIONS } from "./lib/sections";
import { SettingsNavigation } from "./settings-navigation";
import { SettingsSearchResults } from "./settings-search-results";
import { SettingsSectionContent } from "./settings-section-content";
import { useResetSettings } from "./hooks/use-reset-settings";
import { useWorkspaceView } from "@/features/studio/shell/hooks/use-workspace-view";
import { workspaceViewHref } from "@/features/studio/shell/lib/workspace-views";
import type { SettingsPageProps } from "./types/controls";
import "@/features/preferences/preferences.css";

export function SettingsPage({ section, setting }: SettingsPageProps) {
  const [query, setQuery] = useState("");
  const { reveal } = useMotionFeedback();
  const reset = useResetSettings();
  const view = useWorkspaceView();
  const label = SETTINGS_SECTIONS.find((candidate) => candidate.id === section)?.label ?? "";
  const searching = Boolean(query.trim());
  return <div className="settings-page">
    <aside className="settings-sidebar">
      <header className="settings-sidebar-heading">
        <h1>Einstellungen</h1>
        <Button asChild variant="ghost" size="sm"><a href={workspaceViewHref(view)}><ArrowLeft aria-hidden="true" />{view === "studio" ? "Zum KI-Studio" : "Zum Editor"}</a></Button>
      </header>
      <Input type="search" aria-label="Einstellungen durchsuchen" placeholder="Suchen …" value={query} onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Escape" && query) { event.preventDefault(); setQuery(""); } }} />
      <SettingsNavigation section={searching ? null : section} onSelect={() => setQuery("")} />
    </aside>
    <div className="settings-main">
      {searching ? <SettingsSearchResults query={query} onSelect={() => setQuery("")} />
        : <m.section {...reveal} key={section} className="settings-content" aria-labelledby="settings-title">
          <header className="settings-content-heading">
            <h2 id="settings-title">{label}</h2>
            {hasResettableSettings(section) && <Button variant="ghost" size="sm" aria-label={`${label} zurücksetzen`} onClick={() => void reset([section], label)}>Zurücksetzen</Button>}
          </header>
          <FocusedSettingContext value={setting}><SettingsSectionContent section={section} /></FocusedSettingContext>
        </m.section>}
    </div>
  </div>;
}
