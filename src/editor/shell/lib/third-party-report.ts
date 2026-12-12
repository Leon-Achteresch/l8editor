const reports = import.meta.glob<string>("/src/generated/third-party-licenses.txt", { query: "?raw", import: "default" });

export const REPORT_MISSING = "Bericht fehlt in diesem Build. „bun run third-party-licenses“ erzeugt ihn.";

export async function loadThirdPartyReport(): Promise<string> {
  const load = Object.values(reports)[0];
  if (!load) throw new Error(REPORT_MISSING);
  return load();
}
