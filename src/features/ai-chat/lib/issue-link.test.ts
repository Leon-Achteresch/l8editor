import { expect, it } from "vitest";
import { issueDraftUrl } from "./issue-link";

it("prefills title, body and label on the public issue form", () => {
  const url = new URL(issueDraftUrl({ kind: "idea", title: "Viewer: Zoom & Raster", body: "### Idee\nMehr Stufen" }));
  expect(url.origin + url.pathname).toBe("https://github.com/Leon-Achteresch/l8editor/issues/new");
  expect(url.searchParams.get("title")).toBe("Viewer: Zoom & Raster");
  expect(url.searchParams.get("body")).toBe("### Idee\nMehr Stufen");
  expect(url.searchParams.get("labels")).toBe("enhancement");
});

it("keeps the link within the length GitHub accepts", () => {
  const url = new URL(issueDraftUrl({ kind: "bug", title: "Export", body: "x".repeat(20_000) }));
  expect(url.searchParams.get("body")).toHaveLength(6000);
});
