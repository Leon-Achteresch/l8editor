import type { BrandPlan, Rgba } from "../../../src/editor/inspector/brand-color/types/brand-color";

export interface BrandFixtureDocument {
  binding: BrandPlan | null;
  color: Rgba;
}
