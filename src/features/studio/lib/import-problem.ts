import { fileName } from "@/lib/file-name";
import type { StudioMediaProblem } from "../types/studio-media-problem";
import { checkStudioMedia } from "./studio-client";

const SHOWN = 6;
const UNREADABLE = "konnte nicht gelesen werden";
const REASONS: Record<StudioMediaProblem, string> = {
  missing: "ist nicht mehr da",
  empty: "ist leer",
  damaged: "ist beschädigt",
  unsupported: "hat ein Format, das l8editor nicht kennt",
  locked: "ist gerade in einem anderen Programm geöffnet",
};

export async function importProblem(paths: string[]): Promise<string> {
  const checked = await checkStudioMedia(paths).catch((cause: unknown) => { console.error("Die Dateien konnten nicht geprüft werden.", cause); return []; });
  const reasons = new Map(checked.map(({ path, problem }) => [path, problem]));
  const sentences = paths.slice(0, SHOWN).map((path) => {
    const problem = reasons.get(path);
    return `„${fileName(path)}“ ${problem ? REASONS[problem] : UNREADABLE}.`;
  });
  const more = paths.length - SHOWN;
  return [...sentences, ...(more > 0 ? [more === 1 ? "Eine weitere Datei ging auch nicht." : `${more} weitere Dateien gingen auch nicht.`] : [])].join("\n");
}
