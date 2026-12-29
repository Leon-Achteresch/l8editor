import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { effectsQueryOptions } from "./effects";
import keywords from "./effect-keywords.json";
import names from "./effect-names.json";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));

it("loads the search words together with the effects", async () => {
  vi.mocked(engineCall).mockResolvedValue([
    { id: "ec.blur.gaussian", name: "Gaussian Blur", category: "Blur & Sharpen" },
    { id: "plugin.unknown", name: "Sparkle", category: "Custom" },
  ]);
  const effects = await new QueryClient().fetchQuery(effectsQueryOptions);
  expect(effects[0].keywords).toContain("weichzeichner");
  expect(effects[1].keywords).toBeUndefined();
});

it("keeps search words only for effects that have a name", () => {
  expect(Object.keys(keywords).filter((id) => !Object.hasOwn(names, id))).toEqual([]);
});
