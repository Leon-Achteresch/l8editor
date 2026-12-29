const DISK_FULL = /\(os error (?:28|39|112)\)/;

export function exportFailureText(failure: string) {
  const code = DISK_FULL.exec(failure)?.[0];
  return code ? `Der Datenträger ist voll. Schaffe Platz und exportiere erneut. ${code}` : failure;
}
