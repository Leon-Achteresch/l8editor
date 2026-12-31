import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import type { StudioSceneFaultProps } from "./types/studio-chat-props";

export function StudioSceneFault({ text, running }: StudioSceneFaultProps) {
  return <MotionDisclosure lazy className="studio-scene-fault" title={running ? "Fehler im Code, wird berichtigt" : "Fehler im Code"}><pre>{text}</pre></MotionDisclosure>;
}
