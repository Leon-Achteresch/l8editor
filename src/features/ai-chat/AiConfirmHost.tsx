import { Suspense } from "react";
import { useAfterStart } from "@/hooks/use-after-start";
import { LazyAiConfirmDialog } from "./LazyAiConfirmDialog";
import { useConfirmRequests } from "./hooks/use-confirm-requests";
import "./ai-chat.css";

export function AiConfirmHost() {
  const confirmations = useConfirmRequests();
  const needed = useAfterStart(true, confirmations.request !== null);
  return needed && <Suspense fallback={null}><LazyAiConfirmDialog request={confirmations.request} locked={confirmations.locked} onAnswer={confirmations.answer} /></Suspense>;
}
