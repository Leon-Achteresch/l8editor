import type { StudioStyle } from "../../types/studio-style";

export interface StudioStyleManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface StudioStyleItemProps {
  style: StudioStyle;
  used: boolean;
  onUse: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

export interface StudioStyleFormProps {
  style: StudioStyle | null;
  onSave: (style: StudioStyle) => Promise<void>;
  onCancel: () => void;
}
