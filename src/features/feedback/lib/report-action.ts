import type { ProjectMenuAction } from "@/features/shell/types/project-menu";
import { startReport } from "./start-report";

export const REPORT_ACTION: ProjectMenuAction = {
  id: "app.report",
  label: "Problem melden …",
  group: "Hilfe",
  menuGroup: "Hilfe",
  keywords: ["Fehler", "Bug", "Absturz", "Feedback", "Wunsch", "Idee", "Support", "Kontakt", "GitHub", "Issue"],
  onSelect: () => startReport({ error: null }),
};
