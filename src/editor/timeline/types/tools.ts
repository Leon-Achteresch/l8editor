export interface TimelineToolsProps {
  cutMode: boolean;
  disabled: boolean;
  pending: boolean;
  error: string | null;
  onSelect: () => void;
  onCut: () => void;
}
