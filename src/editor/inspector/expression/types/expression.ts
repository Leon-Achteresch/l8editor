import type { PropertyContext, PropertyValue } from "../../types/properties";

export interface PropertyExpressionProps {
  property: PropertyValue;
  expression: string;
  context: PropertyContext;
}
