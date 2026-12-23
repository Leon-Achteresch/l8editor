import { MessageSquareWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { startReport } from "./lib/start-report";
import type { ReportProblemButtonProps } from "./types/report-problem-button";

export function ReportProblemButton({ error, withoutAi, onReport }: ReportProblemButtonProps) {
  return <Button size="sm" variant="ghost" onClick={() => { onReport?.(); startReport({ error, withoutAi }); }}><MessageSquareWarning aria-hidden="true" />Problem melden</Button>;
}
