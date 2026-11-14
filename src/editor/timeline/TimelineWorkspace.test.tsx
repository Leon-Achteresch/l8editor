import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { TimelineWorkspace } from "./TimelineWorkspace";
import { useTimelineCutTool } from "./hooks/use-timeline-cut-tool";
import { activateTimelineTool } from "./lib/timeline-tool-event";
import type { TimelineWorkspaceProps } from "./types/workspace";

function Workspace(props: Omit<TimelineWorkspaceProps, "cutTool">) {
  return <TimelineWorkspace {...props} cutTool={useTimelineCutTool(props)} />;
}

it("keeps cut mode and the timeline in place while a split snapshot applies", async () => {
  const props: Omit<TimelineWorkspaceProps, "cutTool"> = {
    view: "layers", onViewChange: vi.fn(), busy: false, time: 1, selectedLayers: [], execute: vi.fn().mockResolvedValue(true),
    comp: { id: 1, name: "Main", width: 640, height: 360, duration: 5, frameRate: 30, layers: [
      { id: 7, name: "Clip", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
    ] },
  };
  const client = new QueryClient();
  const { rerender } = render(<QueryClientProvider client={client}><Workspace {...props} /></QueryClientProvider>);
  act(() => { activateTimelineTool("editor.cutTool"); });
  const bar = screen.getByRole("button", { name: "Clip schneiden" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing timeline cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 0, 1000, 30));
  fireEvent.click(bar, { clientX: 600, detail: 1 });
  await waitFor(() => expect(props.execute).toHaveBeenCalledTimes(1));
  if (!props.comp) throw new Error("Missing comp");
  const original = props.comp.layers[0];
  if (!original) throw new Error("Missing clip");
  rerender(<QueryClientProvider client={client}><Workspace {...props} comp={{ ...props.comp, layers: [
    { ...original, out: 2 }, { ...original, id: 8, name: "Clip 2", in: 2 },
  ] }} /></QueryClientProvider>);
  expect(screen.getByRole("button", { name: "Clip schneiden" })).toBe(bar);
  expect(screen.getByRole("button", { name: "Clip 2 schneiden" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Clip 2 schneiden" })).toBeTruthy();
  act(() => { activateTimelineTool("editor.selectTool"); });
  expect(screen.getByRole("button", { name: "Clip verschieben" })).toBe(bar);
});

it("shows layer tools only on the layers tab and keeps the search across tab changes", async () => {
  const comp = { id: 1, name: "Main", width: 640, height: 360, duration: 5, frameRate: 30, layers: [
    { id: 7, name: "Clip", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
  ] };
  function Switching() {
    const [view, setView] = useState<TimelineWorkspaceProps["view"]>("layers");
    return <Workspace view={view} onViewChange={setView} busy={false} time={0} selectedLayers={[]} execute={vi.fn().mockResolvedValue(true)} comp={comp} />;
  }
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><Switching /></QueryClientProvider>);
  await user.type(screen.getByRole("searchbox", { name: "Ebenen suchen" }), "Cl");
  await user.click(screen.getByRole("tab", { name: "Spuren" }));
  expect(screen.queryByRole("searchbox", { name: "Ebenen suchen" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Clip verschieben" })).toBeNull();
  await user.click(screen.getByRole("tab", { name: "Ebenen" }));
  expect(screen.getByRole("searchbox", { name: "Ebenen suchen" })).toHaveProperty("value", "Cl");
  expect(screen.getByRole("button", { name: "Clip verschieben" })).toBeTruthy();
});
