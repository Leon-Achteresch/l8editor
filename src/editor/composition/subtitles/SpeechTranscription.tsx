import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSpeechTranscription } from "./hooks/use-speech-transcription";
import type { SpeechTranscriptionProps } from "./types/speech-transcription";

export function SpeechTranscription(props: SpeechTranscriptionProps) {
  const speech = useSpeechTranscription(props);
  if (speech.loading) return null;
  if (!speech.profile) return speech.error ? <p role="alert">{speech.error}</p>
    : <p className="muted">Untertitel aus Sprache brauchen einen Dienst, der Sprache erkennt. Trag ihn im KI-Chat unter „Eigener Endpunkt“ ein.</p>;
  return <fieldset className="subtitle-import-speech" disabled={speech.locked}>
    <legend>Aus Sprache</legend>
    <StudioSelect aria-label="Transkriptionsprofil" options={speech.options} value={speech.profile} disabled={speech.locked} onValueChange={speech.choose} />
    <Input aria-label="Transkriptionsmodell" value={speech.model} readOnly={speech.locked} onChange={(event) => speech.setModel(event.target.value)} />
    <Button size="sm" variant="secondary" disabled={speech.locked || !speech.model.trim()} onClick={() => { void speech.transcribe(); }}>
      {speech.pending ? "Transkribiere …" : "Transkribieren"}
    </Button>
    <p className="muted">{speech.recipient ? `Der Ton der Komposition geht an ${speech.recipient.name}.` : "Der Ton bleibt auf deinem Rechner."}</p>
    {speech.error && <p role="alert">{speech.error}</p>}
  </fieldset>;
}
