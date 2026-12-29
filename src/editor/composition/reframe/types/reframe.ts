export interface ReframeFormat {
  id: string;
  ratio: number;
  use: string;
}

export interface ReframeFormatOptionProps {
  format: ReframeFormat;
  selected: boolean;
  disabled: boolean;
  onToggle: (id: string) => void;
}
