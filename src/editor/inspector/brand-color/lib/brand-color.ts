import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import type { PropertyValue } from "../../types/properties";
import type { BrandChoice, BrandTarget, Rgba } from "../types/brand-color";

const id = z.number().int().positive();
const channel = z.number().min(0).max(1);
const byte = z.number().int().min(0).max(255);
const rgba = z.tuple([channel, channel, channel, channel]);
const roleId = z.object({ layer: id, effect: id }).strict();
const role = z.object({ id: roleId, name: z.string().min(1), layerName: z.string(), color: rgba }).strict();
const newName = z.string().trim().refine((name) => Array.from(name).length > 0 && Array.from(name).length <= 48 && !/\p{Cc}/u.test(name));
const target = z.object({ comp: id, layer: id, prop: id }).strict();
const revision = z.number().int().nonnegative();
const rolesSchema = z.object({ target, targetName: z.string(), roles: z.array(role) }).strict();
const choiceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("existing"), role: roleId }).strict(),
  z.object({ kind: z.literal("new"), name: newName, rgb: z.tuple([byte, byte, byte]) }).strict(),
]);
export const brandPlanSchema = z.object({
  target, targetName: z.string(), choice: choiceSchema, role: roleId, roleName: z.string().min(1), roleLayerName: z.string(),
  before: rgba, after: rgba, expression: z.string().min(1), revision, projectEpoch: revision,
}).strict().refine((plan) => plan.before[3] === plan.after[3] && (plan.choice.kind === "existing"
  ? roleKey(plan.role) === roleKey(plan.choice.role)
  : plan.role.layer === plan.target.layer && plan.choice.rgb.every((value, index) => value / 255 === plan.after[index])
));

const boundSchema = z.object({ layer: id, uid: id, expression: z.string(), evaluated: rgba, expressionError: z.string().optional() });

export const NEW_BRAND_ROLE = "new";
export const brandExpressionMarker = "// l8editor:brand-color:v1\n";
const SHAPE_COLOR = /^contents\/(?:group(?:#\d+)?\/contents\/)*(?:fill|stroke)(?:#\d+)?\/color$/u;

export function isShapeColor(property: PropertyValue) {
  return property.type === "color" && SHAPE_COLOR.test(property.path);
}

export function roleKey(role: z.infer<typeof roleId>) {
  return `${role.layer}:${role.effect}`;
}

export function newBrandChoice(name: string, hex: string): BrandChoice | null {
  const parsed = newName.safeParse(name);
  const color = hex.trim();
  if (!parsed.success || !/^#[\da-f]{6}$/iu.test(color)) return null;
  return {
    kind: "new", name: parsed.data,
    rgb: [Number.parseInt(color.slice(1, 3), 16), Number.parseInt(color.slice(3, 5), 16), Number.parseInt(color.slice(5, 7), 16)],
  };
}

export function brandHex(color: Rgba) {
  return `#${color.slice(0, 3).map((part) => Math.round(part * 255).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function sameTarget(a: BrandTarget, b: BrandTarget) {
  return a.comp === b.comp && a.layer === b.layer && a.prop === b.prop;
}

export async function readBrandRoles(request: BrandTarget) {
  const result = rolesSchema.safeParse(await engineCall("color.roles", { target: request }));
  if (!result.success || !sameTarget(result.data.target, request)) throw new Error("Ungültige Rollenliste für diese Farbeigenschaft.");
  return result.data;
}

export async function readBrandPlan(request: BrandTarget, choice: BrandChoice) {
  const result = brandPlanSchema.safeParse(await engineCall("color.rolePlan", { target: request, choice }));
  if (!result.success || !sameTarget(result.data.target, request) || JSON.stringify(result.data.choice) !== JSON.stringify(choice)) {
    throw new Error("Ungültige Vorschau für diese Rollenwahl.");
  }
  return result.data;
}

export async function readBoundBrandValue(request: BrandTarget, expression: string, time: number) {
  const result = boundSchema.safeParse(await engineCall("prop.get", { ...request, time }));
  if (!result.success || result.data.layer !== request.layer || result.data.uid !== request.prop || result.data.expression !== expression) {
    throw new Error("Der gebundene Wert konnte nicht gelesen werden.");
  }
  if (result.data.expressionError) throw new Error(result.data.expressionError);
  return result.data.evaluated;
}
