import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { z } from "zod";
import type { snapshotSchema } from "../../lib/engine";

export type Scene3dComp = NonNullable<z.infer<typeof snapshotSchema>["comp"]>;
export type Scene3dLayer = Scene3dComp["layers"][number];
export type Scene3dTemplate = "title" | "product" | "logo" | "flythrough";
export type Scene3dMaterial = "matte" | "plastic" | "metal" | "glass";

export interface Scene3dPanelProps {
  comp: Scene3dComp | null;
  selectedLayers: number[];
  busy: boolean;
  execute: ExecuteCommand;
}

export interface Scene3dChoice<Id extends string = string> {
  id: Id;
  label: string;
  image?: string;
}

export interface Scene3dObject extends Scene3dChoice {
  icon: LucideIcon;
}

export interface Scene3dTemplateDefinition extends Scene3dChoice<Scene3dTemplate> {
  hint: string;
}

export interface Scene3dSectionProps {
  title: string;
  hint?: string;
  children: ReactNode;
}

export interface Scene3dTemplateCardProps {
  template: Scene3dTemplateDefinition;
  disabled: boolean;
  onApply?: () => void;
}

export interface Scene3dProductCardProps extends Omit<Scene3dTemplateCardProps, "onApply"> {
  hasModel: boolean;
  onApply: () => void;
  onChooseModel: () => void;
}

export interface Scene3dMaterialPickerProps {
  disabled: boolean;
  hasModel: boolean;
  onMaterial: (preset: Scene3dMaterial | "original") => void;
  onColor: (color: string) => void;
}

export interface Scene3dChoiceRowProps {
  label: string;
  options: readonly Scene3dChoice[];
  disabled: boolean;
  onChoose: (id: string) => void;
}
