export interface TextStyle {
  font?: string;
  style?: string;
  fill?: number[];
}

export interface TextFontFieldsProps {
  name: string;
  font: string;
  style: string;
  busy: boolean;
  onFont: (font: string, styles: string[]) => void;
  onStyle: (style: string) => void;
}

export interface TextColorFieldProps {
  name: string;
  fill: number[];
  busy: boolean;
  onChange: (color: number[]) => void;
}
