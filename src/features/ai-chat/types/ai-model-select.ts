export interface AiModelSelectProps {
  models: string[];
  value: string | null;
  loading: boolean;
  disabled: boolean;
  onChange: (model: string) => void;
}
