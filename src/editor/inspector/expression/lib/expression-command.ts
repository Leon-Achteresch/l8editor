import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import type { PropertyContext, PropertyValue } from "../../types/properties";

const statusSchema = z.object({ expressionError: z.string().optional() });

function target(property: PropertyValue, context: PropertyContext) {
  return { comp: context.comp, layer: context.layer, path: property.path };
}

export function addExpression(property: PropertyValue, context: PropertyContext) {
  return context.execute("prop.setExpression", { ...target(property, context), enabled: true });
}

export function setExpression(property: PropertyValue, context: PropertyContext, expression: string) {
  return context.execute("prop.setExpression", { ...target(property, context), expression });
}

export async function readExpressionError(property: PropertyValue, context: PropertyContext) {
  const status = statusSchema.safeParse(await engineCall("prop.get", { ...target(property, context), time: context.time }));
  return status.success ? status.data.expressionError ?? null : null;
}
