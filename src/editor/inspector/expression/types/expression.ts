import type { GlossaryId } from "@/components/glossary/types/glossary";
import type { PropertyContext, PropertyValue } from "../../types/properties";

export interface PropertyExpressionProps {
  property: PropertyValue;
  expression: string;
  context: PropertyContext;
}

export interface ComputedValueProps {
  name: string;
  term?: GlossaryId | null;
  numbers: number[];
}
