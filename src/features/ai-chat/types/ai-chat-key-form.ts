export interface AiChatKeyFormProps {
  error: string | null;
  onSave: (key: string) => Promise<void>;
}
