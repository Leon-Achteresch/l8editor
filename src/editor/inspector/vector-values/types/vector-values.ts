import type { PropsWithChildren, ReactNode } from "react";
import type { z } from "zod";
import type { vectorValueSnapshotSchema } from "../lib/vector-values";
import type { PropertyContext, PropertyValue } from "../../types/properties";

export type VectorValueSnapshot = z.infer<typeof vectorValueSnapshotSchema>;
export interface VectorValueClipboard {
  snapshot: VectorValueSnapshot | null;
  setSnapshot: (snapshot: VectorValueSnapshot) => void;
}
export type VectorValueProviderProps = PropsWithChildren;
export interface VectorValueActionsProps {
  children?: ReactNode;
  property: PropertyValue;
  context: PropertyContext;
  dirty: boolean;
}
export interface VectorValueFeedback { target: object; message: string; error: boolean }
