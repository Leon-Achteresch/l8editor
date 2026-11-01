import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Settings } from "lucide-react";
import { expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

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
