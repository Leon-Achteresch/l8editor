export interface SpeechTranscriptionProps {
  comp: number;
  disabled: boolean;
  onText: (text: string) => void;
}
