import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SettingRow } from "./setting-row";
import { useResetSettings } from "./hooks/use-reset-settings";
import { ALL_SECTIONS } from "./lib/reset-settings";

export function ResetAllSettings() {
  const reset = useResetSettings();
  return <SettingRow id="general.resetAll" control={<AlertDialog>
    <AlertDialogTrigger asChild><Button variant="secondary" size="sm">Zurücksetzen …</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Alle Einstellungen zurücksetzen?</AlertDialogTitle>
        <AlertDialogDescription>Tastenkürzel, Projekte, Schlüssel und Lizenz bleiben erhalten.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Abbrechen</AlertDialogCancel>
        <AlertDialogAction onClick={() => void reset(ALL_SECTIONS, "Einstellungen")}>Zurücksetzen</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>} />;
}
