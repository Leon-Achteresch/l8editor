export interface TextStylePatch {
  font?: string;
  style?: string;
  fill?: number[];
  apply_fill?: boolean;
}

export interface TextFontFieldsProps {
  name: string;
  font: string;
  style: string;
  busy: boolean;
  onChange: (patch: TextStylePatch) => void;
}

export interface TextColorFieldProps {
  name: string;
  fill: number[];
  busy: boolean;
  onChange: (patch: TextStylePatch) => void;
}
