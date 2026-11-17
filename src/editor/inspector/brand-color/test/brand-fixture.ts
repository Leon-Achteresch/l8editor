import { brandExpressionMarker } from "../lib/brand-color";
import type { BrandChoice, BrandPlan, Rgba } from "../types/brand-color";
import type { PropertyValue } from "../../types/properties";

export const brandFixtureTarget = { comp: 1, layer: 2, prop: 6 };
export const brandFixtureFill: PropertyValue = {
  path: "contents/group/contents/fill/color", uid: 6, name: "Farbe", type: "color", value: [0, 0, 1, 1], keys: [],
};
export const brandFixtureRole = { id: { layer: 2, effect: 20 }, name: "Akzent", layerName: "Titelmarke", color: [1, 0, 0, 1] } satisfies { color: Rgba } & Record<string, unknown>;
export const brandFixtureTargetName = "Titelmarke / Rechteck / Füllung / Farbe";
export const brandFixtureExpression = brandExpressionMarker + 'effect("Markenfarbe")(1)';
export const brandFixtureExisting = { kind: "existing", role: brandFixtureRole.id } satisfies BrandChoice;

export function brandFixturePlan(choice: BrandChoice, revision = 2, color: Rgba = brandFixtureRole.color): BrandPlan {
  return {
    target: brandFixtureTarget, targetName: brandFixtureTargetName, choice, revision, projectEpoch: 1,
    role: brandFixtureRole.id, roleLayerName: brandFixtureRole.layerName,
    roleName: choice.kind === "existing" ? brandFixtureRole.name : `Markenfarbe · ${choice.name}`,
    before: [0, 0, 1, 1],
    after: choice.kind === "existing" ? color : [choice.rgb[0] / 255, choice.rgb[1] / 255, choice.rgb[2] / 255, 1],
    expression: brandFixtureExpression,
  };
}
