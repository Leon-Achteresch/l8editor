export interface CaptionLook {
  id: string;
  label: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  caps?: boolean;
  shadow?: boolean;
}

export interface CaptionLookButtonProps {
  look: CaptionLook;
  selected: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
}
