import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CanvasTrackingPanel } from "./CanvasTrackingPanel";
import { viewerLayer } from "./test/fixtures";

it("shows recoverable tracking errors beside the controls", () => {
  const onTrack = vi.fn().mockResolvedValue(false);
  render(<CanvasTrackingPanel pick={{ source: viewerLayer({ id: 2 }), target: viewerLayer(), point: [100, 60] }} sourceName="Video" targetName="Title" time={0} end={4} busy={false} error="Analyse fehlgeschlagen" onTrack={onTrack} onCancel={vi.fn()} />);
  expect(screen.getByRole("alert").textContent).toBe("Analyse fehlgeschlagen");
  fireEvent.click(screen.getByRole("button", { name: "Bewegung übernehmen" }));
  expect(onTrack).toHaveBeenCalledExactlyOnceWith(32);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Größe des Tracking-Details" }), { target: { value: "" } });
  expect(screen.getByRole("spinbutton", { name: "Größe des Tracking-Details" })).toHaveProperty("value", "");
  expect(screen.getByRole("button", { name: "Bewegung übernehmen" })).toHaveProperty("disabled", true);
});
