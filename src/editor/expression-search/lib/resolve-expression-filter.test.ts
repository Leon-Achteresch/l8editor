import { expect, it } from "vitest";
import { resolveExpressionFilter } from "./resolve-expression-filter";

it("binds an exact property filter to its project, composition and selected layer", () => {
  const target = { generation: 1, comp: 2, layer: 3 };
  expect(resolveExpressionFilter("path:effects/example/value", target, 1, 2, 3)).toBe("path:effects/example/value");
  for (const [generation, comp, layer] of [[2, 2, 3], [1, 4, 3], [1, 2, 5]]) {
    expect(resolveExpressionFilter("path:effects/example/value", target, generation, comp, layer)).toBe("");
  }
  expect(resolveExpressionFilter("path:transform/opacity", null, 1, 2, 3)).toBe("");
  expect(resolveExpressionFilter("animated", target, 2)).toBe("animated");
});
