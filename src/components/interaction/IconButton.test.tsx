import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Settings } from "lucide-react";
import { expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";
import { SharedTooltipProvider } from "./SharedTooltipProvider";
import type { ComponentProps } from "react";

it("shows a titled tooltip on keyboard focus and preserves click behavior", async () => {
  const user = userEvent.setup();
  const click = vi.fn();
  render(<IconButton title="Einstellungen" tooltip="Darstellung anpassen" icon={<Settings />} onClick={click} />);
  const button = screen.getByRole("button", { name: "Einstellungen" });
  expect(button.getAttribute("type")).toBe("button");
  await user.tab();
  expect(document.activeElement).toBe(button);
  const tooltip = await screen.findByRole("tooltip");
  expect(tooltip.textContent).toContain("Einstellungen");
  expect(tooltip.textContent).toBe("Einstellungen");
  expect(button.getAttribute("aria-description")).toBe("Darstellung anpassen");
  expect(document.querySelector('[data-slot="tooltip-content"]')?.getAttribute("data-side")).toBe("bottom");
  await user.keyboard("{Enter}");
  expect(click).toHaveBeenCalledOnce();
});

it("supports placing navigation tooltips beside the button", async () => {
  const user = userEvent.setup();
  render(<IconButton title="Projekt und Medien" tooltip="Projekt und Medien" tooltipSide="right" icon={<Settings />} />);
  await user.tab();
  await screen.findByRole("tooltip");
  expect(document.querySelector('[data-slot="tooltip-content"]')?.getAttribute("data-side")).toBe("right");
});

it("shows the tooltip on hover without repeating identical text", async () => {
  const user = userEvent.setup();
  render(<IconButton title="Einstellungen" tooltip="Einstellungen" icon={<Settings />} />);
  await user.hover(screen.getByRole("button", { name: "Einstellungen" }));
  expect((await screen.findByRole("tooltip")).textContent).toBe("Einstellungen");
});

it("preserves disabled behavior", () => {
  const click = vi.fn();
  render(<IconButton title="Einstellungen" tooltip="Einstellungen" icon={<Settings />} disabled onClick={click} />);
  fireEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
  expect(click).not.toHaveBeenCalled();
});

it("shares tooltip timing while preserving the focused button's title and action", async () => {
  const user = userEvent.setup();
  const click = vi.fn();
  render(<SharedTooltipProvider>
    <IconButton title="Erste Aktion" tooltip="Erste Aktion" icon={<Settings />} />
    <IconButton title="Zweite Aktion" tooltip="Details" icon={<Settings />} onClick={click} />
  </SharedTooltipProvider>);
  await user.tab();
  expect((await screen.findByRole("tooltip")).textContent).toBe("Erste Aktion");
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Zweite Aktion" }));
  expect((await screen.findByRole("tooltip")).textContent).toBe("Zweite Aktion");
  await user.keyboard("{Enter}");
  expect(click).toHaveBeenCalledOnce();
});

it("does not redraw unchanged icons during busy updates but applies actual icon changes", () => {
  const Graphic = vi.fn((props: ComponentProps<"svg">) => <svg {...props} data-testid="graphic" />);
  const { rerender } = render(<IconButton title="Aktion" tooltip="Aktion" icon={<Graphic width={16} />} />);
  rerender(<IconButton title="Aktion" tooltip="Aktion" disabled icon={<Graphic width={16} />} />);
  expect(Graphic).toHaveBeenCalledTimes(1);
  rerender(<IconButton title="Aktion" tooltip="Aktion" icon={<Graphic width={20} />} />);
  expect(screen.getByTestId("graphic").getAttribute("width")).toBe("20");
  expect(Graphic).toHaveBeenCalledTimes(2);
});

it("keeps the tooltip away when a closed menu hands the focus back after a click", () => {
  render(<IconButton title="Stile" tooltip="Stil wählen" icon={<Settings />} />);
  const button = screen.getByRole("button", { name: "Stile" });
  vi.spyOn(button, "matches").mockImplementation((selector) => selector !== ":focus-visible");
  act(() => button.focus());
  expect(document.activeElement).toBe(button);
  expect(screen.queryByRole("tooltip")).toBeNull();
});
