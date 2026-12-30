import type { HalftonePictureName } from "../../shell/types/halftone";

export interface StudioStartingPointModel {
  picture: HalftonePictureName;
  title: string;
  text: string;
}

export interface StudioStartingPointProps {
  point: StudioStartingPointModel;
  onPick: (text: string) => void;
}

export interface StudioStartingPointsProps {
  onPick: (text: string) => void;
}
