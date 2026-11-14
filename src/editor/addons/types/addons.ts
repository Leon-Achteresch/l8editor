import type { ExecuteCommand } from "../../inspector/types/properties";
import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";

export interface AddonsProps {
  busy: boolean;
  execute: ExecuteCommand;
}

export interface AddonDefinition {
  id: string;
  name: string;
  description: string;
  category: string;
  Icon: LucideIcon;
  Tool: ComponentType<AddonToolProps>;
}

export interface AddonToolProps extends AddonsProps {
  onCreated: () => void;
}
