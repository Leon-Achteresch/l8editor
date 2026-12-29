import { Play } from "lucide-react";
import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { useStudioStore } from "../lib/studio-store";
import { useQueueDrag } from "./hooks/use-queue-drag";
import { StudioQueueRow } from "./StudioQueueRow";
import type { StudioQueueProps } from "./types/studio-chat-props";

export function StudioQueue({ messages, blocked }: StudioQueueProps) {
  const { reveal } = useMotionFeedback();
  const move = useStudioStore((state) => state.moveQueued);
  const resume = useStudioStore((state) => state.resumeQueue);
  const running = useStudioStore((state) => state.run !== null);
  const { list, grab, onPointerMove } = useQueueDrag(move);
  const held = messages.some((message) => message.state === "stopped");
  const failed = messages.every((message) => message.state === "failed");
  const title = held ? "Warteschlange angehalten" : failed ? "Nicht gesendet" : blocked ?? "Kommt danach";
  return <m.section {...reveal} className="studio-queue" aria-label="Warteschlange">
    <header><span role="status">{title}</span>{held && <Button size="xs" variant="ghost" onClick={resume}><Play aria-hidden="true" />Fortsetzen</Button>}</header>
    <ol ref={list} onPointerMove={onPointerMove}>{messages.map((message, index) => <StudioQueueRow key={message.id} message={message} position={index + 1} count={messages.length} running={running} onGrab={grab} />)}</ol>
  </m.section>;
}
