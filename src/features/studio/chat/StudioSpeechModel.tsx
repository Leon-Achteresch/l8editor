import { AudioLines } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useStudioStore } from "../lib/studio-store";
import { useSpeechModel } from "./hooks/use-speech-model";
import type { StudioSpeechModelProps } from "./types/studio-chat-props";

const MEGABYTE = 1_000_000;

export function StudioSpeechModel({ thread, onReady }: StudioSpeechModelProps) {
  const goOn = useStudioStore((state) => state.continueWithSpeech);
  const resume = onReady ?? (() => goOn(thread));
  const { model, error, loading, installed, share, load } = useSpeechModel(thread, resume);
  if (!model && !error) return null;
  const percent = Math.round(share * 100);
  return <section className="studio-speech" aria-label="Sprachmodell">
    <AudioLines size={14} aria-hidden="true" />
    <p role="status">{installed ? "Das Sprachmodell ist da." : loading ? <>Sprachmodell wird geladen … <span aria-hidden="true">{percent} %</span></> : "Um Sprache zu verstehen, braucht l8editor einmalig ein Sprachmodell. Es arbeitet auf deinem Rechner."}</p>
    {installed ? <Button size="sm" onClick={resume}>Weitermachen</Button>
      : loading ? <Progress value={percent} aria-label="Sprachmodell wird geladen" />
        : model && <Button size="sm" onClick={() => void load()}>Laden ({Math.round(model.size / MEGABYTE)} MB)</Button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
