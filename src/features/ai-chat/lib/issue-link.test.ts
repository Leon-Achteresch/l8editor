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
  const url = issueDraftUrl({ kind: "bug", title: "Ü".repeat(500), body: "Größe ändern\n".repeat(2000) });
  expect(url.length).toBeLessThanOrEqual(7000);
  expect(new URL(url).searchParams.get("body")?.startsWith("Größe ändern\n")).toBe(true);
});
