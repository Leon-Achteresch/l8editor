import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { useDesktopInfo } from "@/features/desktop/hooks/use-desktop-info";

export function RuntimeStatus() {
  const { data: info, isPending, isError } = useDesktopInfo();
  return <SettingsGroup id="health-runtime-title" title="Umgebung">
    {isPending ? <SettingsRow title="Laufzeit" description={<span role="status">App-Informationen werden geladen …</span>} />
      : isError ? <SettingsRow title="Laufzeit" description={<span role="alert">App-Informationen konnten nicht geladen werden.</span>} />
      : <>
        <SettingsRow title="Laufzeit" control={<span className="settings-value">{info ? "Desktop-App" : "Browser"}</span>} />
        {info && <>
          <SettingsRow title="Version" control={<span className="settings-value mono">v{info.version}</span>} />
          <SettingsRow title="Plattform" control={<span className="settings-value mono">{info.platform} · {info.arch}</span>} />
        </>}
      </>}
  </SettingsGroup>;
}
