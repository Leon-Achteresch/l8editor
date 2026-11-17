import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { GuideLines } from "./GuideLines";
import { snapshotSchema } from "../../lib/engine";

it("draws pixel and percentage guides, skips out-of-frame legacy lines and follows current comp data", () => {
  const guides = [{ vertical: true, position: 10, percent: true }, { vertical: false, position: 240, percent: false }, { vertical: true, position: -20, percent: false }];
  const { container, rerender } = render(<GuideLines guides={guides} width={1080} height={1920} />);
  expect(container.querySelectorAll("line")).toHaveLength(2);
  expect(container.querySelector("line")?.getAttribute("x1")).toBe("108");
  expect(container.querySelectorAll("line")[1]?.getAttribute("y1")).toBe("240");
  rerender(<GuideLines guides={guides} width={2160} height={3840} />);
  expect(container.querySelector("line")?.getAttribute("x1")).toBe("216");
  expect(container.querySelectorAll("line")[1]?.getAttribute("y1")).toBe("240");
  rerender(<GuideLines guides={[]} width={1080} height={1920} />);
  expect(container.querySelector("line")).toBeNull();
});
it("preserves guide lines from the native snapshot and rejects malformed overlay data", () => {
  const snapshot = { project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null,
    comp: { id: 1, name: "Comp", width: 1080, height: 1920, duration: 5, frameRate: 30, layers: [], guides: [{ vertical: true, position: 50 }] } };
  expect(snapshotSchema.parse(snapshot).comp?.guides).toEqual([{ vertical: true, position: 50, percent: false }]);
  expect(snapshotSchema.safeParse({ ...snapshot, comp: { ...snapshot.comp, guides: [{ vertical: true, position: "bad" }] } }).success).toBe(false);
  expect(snapshotSchema.parse({ ...snapshot, comp: { ...snapshot.comp, guides: undefined } }).comp?.guides).toBeUndefined();
});
