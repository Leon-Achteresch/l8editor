export interface AiModelSelectProps {
  models: string[];
  value: string | null;
  loading: boolean;
  disabled: boolean;
  nameOf?: (id: string) => string;
  onChange: (model: string) => void;
}
