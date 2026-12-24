export interface AiChatCliSetupProps {
  hint: string;
  command: string | null;
  checking: boolean;
  onRecheck: () => void;
}
