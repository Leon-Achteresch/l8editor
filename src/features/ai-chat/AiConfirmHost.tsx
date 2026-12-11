import { AiConfirmDialog } from "./AiConfirmDialog";
import { useConfirmRequests } from "./hooks/use-confirm-requests";
import "./ai-chat.css";

export function AiConfirmHost() {
  const confirmations = useConfirmRequests();
  return <AiConfirmDialog request={confirmations.request} onAnswer={confirmations.answer} />;
}
