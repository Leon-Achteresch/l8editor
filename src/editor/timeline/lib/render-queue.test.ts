import { expect, it } from "vitest";
import { renderQueueSchema } from "./render-queue";

it("preserves a worker failure reason and every output destination", () => {
  const result = renderQueueSchema.parse({
    rendering: false,
    progress: null,
    items: [
      {
        id: 1,
        compName: "Film",
        status: { Failed: "No space left on device" },
        statusLabel: "Failed",
        outputPath: "/film.mp4",
        renderSettingsSummary: "Best",
        outputModuleSummary: "H.264",
        extraOutputs: [
          { summary: "PNG", outputPath: "/frames/film_[#####].png" },
        ],
      },
    ],
  });
  expect(result.items[0]).toMatchObject({
    status: "Failed",
    failure: "No space left on device",
    statusLabel: "Export fehlgeschlagen",
  });
  expect(result.items[0].extraOutputs).toHaveLength(1);
});
