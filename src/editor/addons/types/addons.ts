import type { ExecuteCommand } from "../../inspector/types/properties";
import type { ProjectItem } from "../../project/types/project-workspace";
import type { Addon, AddonField, AddonLimits, AddonRow, AddonState, AddonTarget, AddonValues } from "./addon-catalog";

export interface AddonsPanelProps {
  active: boolean;
  onOpen: (target: AddonTarget) => void;
}

export interface AddonPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpen: (target: AddonTarget) => void;
}

export interface AddonCardProps {
  addon: Addon;
  onOpen: (target: AddonTarget) => void;
}

export interface AddonStart {
  comp: number | null;
}

export interface AddonDialogProps {
  target: AddonTarget;
  start: AddonStart;
  items: ProjectItem[];
  busy: boolean;
  engineError: string | null;
  execute: ExecuteCommand;
  onClose: () => void;
}

export interface AddonFormProps extends AddonDialogProps {
  addon: Addon;
  state: AddonState;
}

export interface AddonFieldContext {
  items: ProjectItem[];
  disabled: boolean;
  onImport: () => void;
}

export interface AddonFieldProps extends AddonFieldContext {
  field: AddonField;
  value: unknown;
  onChange: (value: unknown) => void;
  picture?: number | null;
}

export interface AddonFieldsProps extends AddonFieldContext {
  fields: AddonField[];
  values: AddonValues;
  onChange: (id: string, value: unknown) => void;
}

export interface AddonListRowProps {
  field: AddonField;
  row: AddonRow;
  position: number;
  removable: boolean;
  disabled: boolean;
  onChange: (row: AddonRow) => void;
  onRemove: () => void;
}

export interface AddonNumberInputProps {
  field: AddonLimits;
  label: string;
  value: unknown;
  className?: string;
  disabled: boolean;
  onChange: (value: number) => void;
}

export interface AddonMediaPickerProps {
  label: string;
  items: ProjectItem[];
  chosen: number[];
  disabled: boolean;
  onPick: (id: number) => void;
  onImport: () => void;
}

export interface AddonSourceProps {
  addon: { id: string; name: string | null };
  busy: boolean;
  onEdit: () => void;
}
