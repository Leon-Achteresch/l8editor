export interface ProjectMenuAction {
  id: string;
  label: string;
  disabled?: boolean;
  group?: string;
  menuGroup?: string;
  hint?: string;
  keywords?: string[];
  reason?: string;
  onSelect: () => void;
}
