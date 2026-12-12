export interface AiChatEndpointFormProps {
  error: string | null;
  onSave: (baseUrl: string, key: string) => Promise<string | null>;
}
