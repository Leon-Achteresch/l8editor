import { SettingsGroup } from "@/features/preferences/settings-group";
import { useDesktopInfo } from "@/features/desktop/hooks/use-desktop-info";
import { SettingRow } from "./setting-row";

const PLATFORMS: Record<string, string> = { windows: "Windows", macos: "macOS", linux: "Linux" };

export function RuntimeStatus() {
  const { data: info, isPending, isError } = useDesktopInfo();
  const failure = isError ? <span role="alert">App-Informationen konnten nicht geladen werden.</span> : undefined;
  const runtime = isPending ? "Wird geladen …" : info ? `Desktop-App · ${PLATFORMS[info.platform] ?? info.platform} · ${info.arch}` : isError ? "Unbekannt" : "Browser";
  return <SettingsGroup title="System">
    <SettingRow id="system.runtime" description={failure} control={<span className="settings-value">{runtime}</span>} />
  </SettingsGroup>;
}
