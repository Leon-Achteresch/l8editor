import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppShell } from "@/features/shell/app-shell";
import { CanvasToolMenu } from "./CanvasToolMenu";

it("renders tools inline with the canvas instead of in the app header", async () => {
  const onTool = vi.fn();
  render(<AppShell><CanvasToolMenu tool="text" onTool={onTool} canTrack /></AppShell>);
  const trigger = within(screen.getByRole("main")).getByRole("button", { name: "Werkzeuge" });
  expect(within(screen.getByRole("banner")).queryByRole("button", { name: "Werkzeuge" })).toBeNull();
  trigger.focus();
  await userEvent.keyboard("{Enter}");
  const items = screen.getAllByRole("menuitemradio");
  expect(items).toHaveLength(8);
  expect(screen.getByRole("menuitemradio", { name: /^Text/ }).getAttribute("aria-checked")).toBe("true");
  await userEvent.keyboard("{Home}{ArrowDown}{Enter}");
  expect(onTool).toHaveBeenCalledWith("hand");
});

it("keeps unavailable tools discoverable without allowing selection", async () => {
  render(<CanvasToolMenu />);
  await userEvent.click(screen.getByRole("button", { name: "Werkzeuge" }));
  expect(screen.getAllByRole("menuitemradio")).toHaveLength(8);
  expect(screen.getAllByRole("menuitemradio").every((item) => item.getAttribute("aria-disabled") === "true")).toBe(true);
});

it("disables editing while busy and tracking without a suitable selection", async () => {
  render(<CanvasToolMenu onTool={vi.fn()} busy />);
  await userEvent.click(screen.getByRole("button", { name: "Werkzeuge" }));
  expect(screen.getByRole("menuitemradio", { name: /^Hand/ }).getAttribute("aria-disabled")).toBeNull();
  expect(screen.getByRole("menuitemradio", { name: /^Rechteck/ }).getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByRole("menuitemradio", { name: "Bewegung verfolgen" }).getAttribute("aria-disabled")).toBe("true");
});

it("activates the selected tool before the closing menu restores focus", async () => {
  const onTool = vi.fn();
  render(<CanvasToolMenu onTool={onTool} canTrack />);
  await userEvent.click(screen.getByRole("button", { name: "Werkzeuge" }));
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Bewegung verfolgen" }));
  expect(onTool).toHaveBeenCalledExactlyOnceWith("track");
});

it("restores canvas focus without applying the old choice again", async () => {
  const onTool = vi.fn();
  const onToolFocus = vi.fn();
  const view = render(<CanvasToolMenu onTool={onTool} onToolFocus={onToolFocus} canTrack />);
  await userEvent.click(screen.getByRole("button", { name: "Werkzeuge" }));
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Bewegung verfolgen" }));
  expect(onTool).toHaveBeenCalledExactlyOnceWith("track");
  await waitFor(() => expect(onToolFocus).toHaveBeenCalledOnce());
  view.rerender(<CanvasToolMenu tool="select" onTool={onTool} onToolFocus={onToolFocus} canTrack />);
  expect(onTool).toHaveBeenCalledTimes(1);
});

it("offers the timeline cut tool in the same menu and marks it active", async () => {
  const onCut = vi.fn();
  render(<CanvasToolMenu tool="select" onTool={vi.fn()} canCut onCut={onCut} />);
  await userEvent.click(screen.getByRole("button", { name: "Werkzeuge" }));
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Schneiden" }));
  expect(onCut).toHaveBeenCalledOnce();
});

it("shows cut mode as the active tool", async () => {
  render(<CanvasToolMenu tool="select" onTool={vi.fn()} canCut cutMode onCut={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: "Werkzeuge" }));
  expect(screen.getByRole("menuitemradio", { name: "Schneiden" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("menuitemradio", { name: /^Auswählen/ }).getAttribute("aria-checked")).toBe("false");
});
