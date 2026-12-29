import type { ReactElement } from "react";
import type { ExecuteCommand } from "../../../inspector/types/properties";

export type AlignTarget = "selection" | "composition";

export type AlignEdge = "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom";

export interface AlignAction {
  edge: AlignEdge;
  title: string;
  icon: ReactElement;
}

export interface LayerAlignOptions {
  selectedLayers: number[];
  busy: boolean;
  execute: ExecuteCommand;
}

export type AlignPopoverProps = LayerAlignOptions;
