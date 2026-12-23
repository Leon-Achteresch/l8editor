import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { afterEach, expect, it, vi } from "vitest";
import { EditorVisibilityContext } from "@/editor/lib/editor-visibility-context";
import type { Snapshot } from "@/editor/types/editor";
import { GuideHost } from "./GuideHost";
import { useGuideStore } from "./lib/guide-store";
import { world } from "./test/world";

const texts = vi.hoisted(() => ({ ready: false }));
vi.mock("@/editor/inspector/hooks/use-property-texts-ready", () => ({ usePropertyTextsReady: () => texts.ready }));

afterEach(() => act(() => useGuideStore.setState({ run: null, request: null, world: null })));

it("starts a guide only once the German names are there", async () => {
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  const { epoch, time, selected, comp } = world({});
  const snapshot: Snapshot = { project: { epoch, path: null, dirty: false, time, selectedLayers: selected, items: [] }, layer: null, viewer: [], comp };
  const client = new QueryClient();
  const host = () => <QueryClientProvider client={client}><LazyMotion features={domAnimation}><EditorVisibilityContext value>
    <button data-guide="timeline.ruler">Zeitlineal</button><GuideHost snapshot={snapshot} playing={false} execute={async () => true} />
  </EditorVisibilityContext></LazyMotion></QueryClientProvider>;
  const { rerender } = render(host());
  act(() => useGuideStore.getState().start({ title: "Zeit", layer: "Titel", steps: [{ text: "Zieh den Abspielkopf.", anchor: "timeline.ruler", done: { kind: "time", at: 2 } }] }, "g"));
  expect(screen.queryByRole("region")).toBeNull();
  texts.ready = true;
  rerender(host());
  expect(await screen.findByRole("region", { name: "Führung: Zeit" })).toBeTruthy();
});
