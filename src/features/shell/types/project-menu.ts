export interface ProjectMenuAction {
  id: string;
  label: string;
  disabled?: boolean;
  onSelect: () => void;
}
