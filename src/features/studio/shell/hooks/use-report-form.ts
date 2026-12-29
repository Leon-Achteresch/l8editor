import { useEffect } from "react";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";

export function useReportForm(studio: boolean) {
  const asked = useFeedbackStore((state) => state.request !== null && state.formId === null);
  const formOpen = useFeedbackStore((state) => state.formId !== null);
  const openForm = useFeedbackStore((state) => state.openForm);
  useEffect(() => { if (studio && asked) openForm(); }, [studio, asked, openForm]);
  return formOpen;
}
