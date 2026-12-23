import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import type { TimelineLayer } from "../../timeline/types/row";
import { ClipEdges } from "../../transitions/ClipEdges";
import { motionPreset } from "../test/motion-preset";
import type { LibraryStage } from "../types/effects-panel";
import { libraryDrop } from "./library-drop-target";
import { motionEntry } from "./motion-entry";

const execute = vi.fn();
const clip: TimelineLayer = { id: 7, name: "Szene", type: "Footage", in: 1, out: 5, start: 1, stretch: 100 };
const stage: LibraryStage = { projectGeneration: 1, comp: 1, width: 1920, height: 1080, busy: false, layers: [clip], selected: [], viewer: [], execute };
const edges = <ClipEdges clip={clip} start={clip.in} end={clip.out} duration={10} frameRate={25} reachable busy={false} execute={execute} />;
const original = document.elementFromPoint;

function dropOnHandle() {
  const handle = screen.getByRole("slider", { name: "Szene einblenden (Bild)" });
  document.elementFromPoint = () => handle;
  return libraryDrop(motionEntry(motionPreset({ id: "popIn", name: "Pop", category: "Einblenden" })), 0, 0, stage);
}

afterEach(() => { document.elementFromPoint = original; });

it("reaches the clip when an animation is dropped right on a fade handle", () => {
  render(<MotionProvider>{edges}</MotionProvider>);
  expect(dropOnHandle()).toMatchObject({ accepted: true, hint: "Szene", layers: [{ id: 7 }] });
});

it("keeps the whole row highlighted when the handle lies inside a layer row", () => {
  const { container } = render(<MotionProvider><div className="layer-timeline-row" data-layer-target="7">{edges}</div></MotionProvider>);
  const row = container.querySelector(".layer-timeline-row")!;
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 900, 26));
  expect(dropOnHandle().target?.box.width).toBe(900);
});
