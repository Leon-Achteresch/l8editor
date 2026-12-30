export interface AiChatKeyFormProps {
  intro?: string;
  error: string | null;
  onSave: (key: string) => Promise<string | null>;
}
