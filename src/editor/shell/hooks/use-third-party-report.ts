import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { loadThirdPartyReport, REPORT_MISSING } from "../lib/third-party-report";
import type { ThirdPartyReport } from "../types/third-party-report";

export function useThirdPartyReport(): ThirdPartyReport {
  const [report, setReport] = useState<ThirdPartyReport>({ text: null, error: null });
  useEffect(() => {
    let active = true;
    loadThirdPartyReport().then(
      (text) => { if (active) setReport({ text, error: null }); },
      (cause: unknown) => { if (active) setReport({ text: null, error: errorMessage(cause, REPORT_MISSING) }); },
    );
    return () => { active = false; };
  }, []);
  return report;
}
