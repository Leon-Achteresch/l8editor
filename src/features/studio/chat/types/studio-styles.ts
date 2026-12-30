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

export interface StyleForm {
  style: StudioStyle | null;
  name: string;
  description: string;
  instructions: string;
}

export interface StudioStyleFormProps {
  form: StyleForm;
  onChange: (form: StyleForm) => void;
  onSave: (style: StudioStyle) => Promise<void>;
  onCancel: () => void;
}
