import { describe, expect, it } from "vitest";
import { editorStage } from "./editor-stage";

describe("editorStage", () => {
  it("names the stage from the open composition and the layer selection", () => {
    expect(editorStage(null)).toBe("empty");
    expect(editorStage({ comp: null, project: { selectedLayers: [] } })).toBe("empty");
    expect(editorStage({ comp: {}, project: { selectedLayers: [] } })).toBe("comp");
    expect(editorStage({ comp: {}, project: { selectedLayers: [2] } })).toBe("selection");
  });
});
