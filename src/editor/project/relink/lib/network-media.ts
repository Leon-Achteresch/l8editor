import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import type { CheckedMedia, MissingMedia } from "../types/relink";

const checkedSchema = z.object({ checked: z.number(), missing: z.number() });

export function networkFolders(missing: MissingMedia[]) {
  return [...new Set(missing.flatMap(media => media.network ?? []))];
}

export async function allowMediaFolder(folder: string): Promise<CheckedMedia> {
  return checkedSchema.parse(await engineCall("l8.allowMediaFolder", { folder }));
}

export function allowedMediaStatus({ checked, missing }: CheckedMedia) {
  const found = checked - missing;
  const connected = found === 1 ? "1 Medium verbunden." : `${found} Medien verbunden.`;
  if (missing === 0) return connected;
  return `${connected} ${missing === 1 ? "1 Datei" : `${missing} Dateien`} im Ordner nicht gefunden.`;
}
