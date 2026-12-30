import type { useReferenceVideo } from "../hooks/use-reference-video";
import type { ReferenceRange, ReferenceVideo, ReferenceWish } from "./reference-video";

export type ReferenceController = ReturnType<typeof useReferenceVideo>;

export interface ReferenceCardProps {
  reference: ReferenceController;
  cost?: boolean;
}

export interface ReferenceProgressProps {
  name: string;
  progress: number;
  onCancel: () => void;
}

export interface ReferenceErrorProps {
  message: string;
  onChoose: () => void;
  onClose: () => void;
}

export interface ReferenceWishFieldsProps {
  wish: ReferenceWish;
  onChange: (change: Partial<ReferenceWish>) => void;
}

export interface ReferenceRangeFieldProps {
  duration: number;
  range: ReferenceRange;
  onChange: (range: ReferenceRange) => void;
}

export interface ReferenceContentsProps {
  video: ReferenceVideo;
  wish: ReferenceWish;
  cost: boolean;
  onImagesChange: (images: boolean) => void;
}
