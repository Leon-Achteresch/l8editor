import { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { chooseRelinkFile, chooseRelinkFolder, relinkSteps, RELINK_UNDO_LABEL, searchFolder } from "../lib/relink-missing";
import type { RelinkLinks, RelinkMissingMediaProps, RelinkSearch } from "../types/relink";

export function useRelinkMissing({ missing, execute, onRelinked }: RelinkMissingMediaProps) {
  const [search, setSearch] = useState<RelinkSearch>({});
  const [manual, setManual] = useState<RelinkLinks>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const links: RelinkLinks = {};
  for (const media of missing) {
    const result = search[media.item];
    const path = manual[media.item] ?? (result?.status === "matched" ? result.path : undefined);
    if (path) links[media.item] = path;
  }
  const count = Object.keys(links).length;
  const run = async (task: () => Promise<void>, fallback: string) => {
    setPending(true);
    setError(null);
    try { await task(); }
    catch (cause) { setError(errorMessage(cause, fallback)); }
    finally { setPending(false); }
  };
  const chooseFolder = () => run(async () => {
    const folder = await chooseRelinkFolder();
    if (folder) setSearch(await searchFolder(folder));
  }, "Suche fehlgeschlagen.");
  const chooseFile = (item: number, name: string) => run(async () => {
    const path = await chooseRelinkFile(name);
    if (path) setManual(current => ({ ...current, [item]: path }));
  }, "Datei nicht wählbar.");
  const confirm = () => run(async () => {
    if (!await execute("engine.batch", { label: RELINK_UNDO_LABEL, steps: relinkSteps(links) })) throw new Error("Verknüpfen fehlgeschlagen.");
    setSearch({});
    setManual({});
    onRelinked();
  }, "Verknüpfen fehlgeschlagen.");
  return { search, links, count, pending, error, chooseFolder, chooseFile, confirm };
}
