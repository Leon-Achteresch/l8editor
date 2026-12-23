import { MessageSquareText, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { FeedbackDraftForm } from "./FeedbackDraftForm";
import { useFeedbackStore } from "./lib/feedback-store";
import type { FeedbackPanelProps } from "./types/feedback-form";

export function FeedbackPanel({ id, onClose }: FeedbackPanelProps) {
  const body = useRef<HTMLDivElement>(null);
  const closeForm = useFeedbackStore((state) => state.closeForm);
  const remove = useFeedbackStore((state) => state.remove);
  const finished = useFeedbackStore((state) => (state.drafts.find((stored) => stored.id === id)?.state ?? "editing") !== "editing");
  useEffect(() => { body.current?.querySelector("textarea")?.focus(); }, [id]);
  const leave = () => { closeForm(); onClose(); };
  const finish = () => { remove(id); leave(); };
  return <aside className="ai-chat" aria-label="Problem melden">
    <header className="ai-chat-header">
      <h2 className="feedback-title">Problem melden</h2>
      <IconButton icon={<MessageSquareText size={15} />} title="Zum KI-Chat" tooltip="Die Meldung bleibt gespeichert" onClick={closeForm} />
      <IconButton icon={<X size={15} />} title="Schließen" tooltip="Die Meldung bleibt gespeichert" onClick={onClose} />
    </header>
    <div ref={body} className="feedback-panel-body">
      <FeedbackDraftForm key={id} id={id} onFinish={(result) => { if (result === "discarded") leave(); }} />
      {finished && <Button size="sm" onClick={finish}>Fertig</Button>}
    </div>
  </aside>;
}
