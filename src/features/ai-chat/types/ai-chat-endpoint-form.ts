export interface AiChatEndpointFormProps {
  baseUrl: string | null;
  error: string | null;
  onSave: (baseUrl: string, key: string) => Promise<string | null>;
  onCancel: () => void;
  onRemove: () => void;
}
