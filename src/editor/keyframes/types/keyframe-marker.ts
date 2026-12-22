export interface KeyframeMarkerProps {
  property: string;
  time: number;
  duration: number;
  tooltip: string;
  selected: boolean;
  disabled: boolean;
  onSelect: (toggle: boolean) => void;
}
