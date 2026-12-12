import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsLayout } from "@/features/preferences/settings-layout";
import { SettingsRow } from "@/features/preferences/settings-row";
import { LicenseKeyForm } from "./license-key-form";
import { useLicense } from "./hooks/use-license";
import { describeLicense } from "./lib/describe-license";
import { openPurchase } from "./lib/license";
import "./license.css";

export function LicenseSettingsPage() {
  const license = useLicense();
  const status = license.status;
  const description = status ? describeLicense(status) : license.loadError ? <span role="alert">{license.loadError}</span> : license.isPending ? "Wird geladen …" : "In der Desktop-App verfügbar.";
  const canBuy = status?.state === "trial" || status?.state === "expired";
  return <SettingsLayout section="license" title="Lizenz" description="Status und Aktivierung von l8editor Pro.">
    <SettingsGroup id="license-status-title" title="Status">
      <SettingsRow title="l8editor Pro" description={description}
        control={canBuy ? <Button onClick={() => void openPurchase()}>Pro kaufen</Button> : undefined} />
    </SettingsGroup>
    {status && status.state !== "selfBuilt" && <LicenseKeyForm busy={license.busy} error={license.activateError} onActivate={license.activate} onLoadFile={license.loadFile} />}
  </SettingsLayout>;
}
