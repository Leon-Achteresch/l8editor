import { isWindowsOutputPath } from "./output-path";

const DEVICE_STEM = /^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[1-9¹²³])$/i;

export function windowsOutputFilenameError(path: string, sourceName?: string) {
  if (!isWindowsOutputPath(path)) return null;
  // A name copied from a POSIX source may itself contain a backslash.
  const name = sourceName ?? path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
  if (!name) return "Am Ende des Ausgabepfads fehlt der Dateiname.";
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) return "Der Dateiname enthält ein unter Windows unzulässiges Zeichen.";
  if (path.startsWith("\\\\?\\")) return null;
  if (/[. ]$/.test(name)) return "Der Windows-Dateiname endet mit einem Punkt oder Leerzeichen.";
  const stem = name.split(".", 1)[0].replace(/ +$/, "");
  return DEVICE_STEM.test(stem) ? `„${stem}“ ist unter Windows als Gerätename reserviert. Bitte den Dateinamen ändern.` : null;
}
