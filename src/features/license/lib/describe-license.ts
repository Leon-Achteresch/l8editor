import type { LicenseStatus } from "../types/license-status";

const DATE_FORMAT = new Intl.DateTimeFormat("de-DE", { dateStyle: "long" });

function day(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : DATE_FORMAT.format(date);
}

export function describeLicense(status: LicenseStatus) {
  const summary = summarize(status);
  return "licenseProblem" in status && status.licenseProblem ? `${summary} Gespeicherte Lizenz: ${status.licenseProblem}` : summary;
}

function summarize(status: LicenseStatus) {
  switch (status.state) {
    case "selfBuilt": return "Eigenbau: alle Funktionen frei, keine Lizenz nötig.";
    case "licensed": return `Aktiv für ${status.email}. Updates bis ${day(status.updatesUntil)}.`;
    case "trial": return `Testphase: noch ${status.daysLeft} ${status.daysLeft === 1 ? "Tag" : "Tage"}. KI-Agent und Bearbeiten über MCP sind frei.`;
    case "expired": return "Testphase abgelaufen. KI-Agent und Bearbeiten über MCP brauchen Pro; Bearbeitung, Export und Lesen über MCP bleiben frei.";
  }
}
