import type { ExportOptions } from "../types/export";

const resolutionLabels: Record<string, string> = {
  full: "Originalauflösung",
  half: "Halbe Auflösung",
  quarter: "Viertelauflösung",
};

export function exportScopeSummary({ timeSpan, start, end, resolution, frameRate }: ExportOptions) {
  let range = "Gesamte Komposition";
  if (timeSpan === "workArea") range = "Arbeitsbereich";
  if (timeSpan === "custom") {
    range = start && end ? `${start.replace(".", ",")}–${end.replace(".", ",")} s` : "Eigener Bereich";
  }
  const rate = frameRate && `${frameRate.replace(".", ",")} fps`;
  return [range, resolutionLabels[resolution], rate].filter(Boolean).join(" · ");
}
