import { LicenseSettingsPage } from "@/features/license/license-settings-page";
import { McpSettingsPage } from "@/features/mcp/mcp-settings-page";
import { AppearanceSection } from "./sections/appearance-section";
import { BackupSettings } from "./sections/backup-settings";
import { ExportSettings } from "./sections/export-settings";
import { GeneralSettings } from "./sections/general-settings";
import { PlaybackSettings } from "./sections/playback-settings";
import { PrivacySettings } from "./sections/privacy-settings";
import { ProjectSettings } from "./sections/project-settings";
import { StorageSettings } from "./sections/storage-settings";
import { SystemSettings } from "./sections/system-settings";
import { TimelineSettings } from "./sections/timeline-settings";
import { ShortcutSettings } from "./shortcuts/shortcut-settings";
import type { ComponentType } from "react";
import type { SettingsPageProps } from "./types/controls";
import type { SettingsSectionId } from "./types/setting";

const CONTENT: Record<SettingsSectionId, ComponentType> = {
  general: GeneralSettings, appearance: AppearanceSection, project: ProjectSettings, timeline: TimelineSettings, playback: PlaybackSettings,
  storage: StorageSettings, backup: BackupSettings, export: ExportSettings, shortcuts: ShortcutSettings, mcp: McpSettingsPage,
  privacy: PrivacySettings, license: LicenseSettingsPage, desktop: SystemSettings,
};

export function SettingsSectionContent({ section }: Pick<SettingsPageProps, "section">) {
  const Content = CONTENT[section];
  return <Content />;
}
