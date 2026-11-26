import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXPORT_OPTIONS,
  EXPORT_FORMATS,
  exportFileName,
  exportPaths,
  exportRequest,
  exportValidation,
} from "./export-settings";

describe("export destinations and settings", () => {
  it("creates distinct paths for formats sharing an extension and groups sequences", () => {
    const paths = exportPaths(
      "/tmp/Grüße & Videos/",
      "Film",
      EXPORT_FORMATS.map((format) => format.id),
    );
    expect(new Set(paths.map((format) => format.path)).size).toBe(14);
    expect(paths.find((format) => format.id === "png")?.path).toBe(
      "/tmp/Grüße & Videos/Film_png/Film_[#####].png",
    );
    expect(exportPaths("C:\\Exports\\", "Film", ["h264"])[0].path).toBe(
      "C:\\Exports\\Film_h264.mp4",
    );
    expect(exportPaths("/", "Film", ["h264"])[0].path).toBe("/Film_h264.mp4");
  });
  it("exports the full composition by default and enables alpha only in supporting formats", () => {
    const request = exportRequest(
      3,
      "/out",
      "Film",
      ["h264", "prores", "png"],
      { ...DEFAULT_EXPORT_OPTIONS, transparency: true },
    );
    expect(request.settings).toMatchObject({
      timeSpan: "comp",
      resolution: "full",
      proxyUse: "none",
      frameRate: null,
    });
    expect(request.outputs.map((output) => output.channels)).toEqual([
      "rgb",
      "rgba",
      "rgba",
    ]);
    expect(request.outputs[1]).toMatchObject({
      proresProfile: "4444",
      audio: "auto",
    });
    expect(request.outputs[2].audio).toBe("off");
  });
  it.each(["../Film", "a/b", "Film[compName]", "Film#", "Film.", "", "a:b"])(
    "rejects unsafe filename %s",
    (name) => {
      expect(
        exportValidation(name, ["h264"], DEFAULT_EXPORT_OPTIONS),
      ).not.toBeNull();
    },
  );
  it("normalizes a composition name without changing Unicode", () => {
    expect(exportFileName("Grüße / Entwurf: 1")).toBe("Grüße _ Entwurf_ 1");
  });
  it.each([
    ["-1", "2"],
    ["1", "1"],
    ["4", "2"],
    ["0", "6"],
    ["", "2"],
    ["NaN", "2"],
  ])("rejects invalid time range %s–%s", (start, end) => {
    expect(
      exportValidation(
        "Film",
        ["h264"],
        { ...DEFAULT_EXPORT_OPTIONS, timeSpan: "custom", start, end },
        5,
      ),
    ).not.toBeNull();
  });
  it("accepts fractional rates and ranges and rejects missing formats or infinite values", () => {
    expect(
      exportValidation(
        "Film",
        ["h264"],
        {
          ...DEFAULT_EXPORT_OPTIONS,
          frameRate: "29.97",
          timeSpan: "custom",
          start: "0.25",
          end: "4.75",
        },
        5,
      ),
    ).toBeNull();
    expect(exportValidation("Film", [], DEFAULT_EXPORT_OPTIONS)).not.toBeNull();
    expect(
      exportValidation("Film", ["h264"], {
        ...DEFAULT_EXPORT_OPTIONS,
        frameRate: "Infinity",
      }),
    ).not.toBeNull();
  });
});

it("rejects frame rates below the minimum advertised by the export form", () => {
  expect(exportValidation("Film", ["h264"], { ...DEFAULT_EXPORT_OPTIONS, frameRate: "0.5" })).toContain("1 und 240");
});

it("previews the canonical AIFF extension used by the native renderer", () => {
  expect(exportPaths("/out", "Audio", ["aiff"])[0]?.path).toBe("/out/Audio_aiff.aif");
});

it("keeps a backslash inside a POSIX folder name instead of switching path style", () => {
  expect(exportPaths("/tmp/QA\\folder", "Film", ["h264"])[0]?.path).toBe("/tmp/QA\\folder/Film_h264.mp4");
});

it("retains a literal trailing backslash in a POSIX sequence folder", () => {
  expect(exportPaths("/out/take\\", "Film", ["png"])[0].path).toBe("/out/take\\/Film_png/Film_[#####].png");
});
