import { Input } from "@/components/ui/input";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MotionDisclosure } from "./MotionDisclosure";
import { MotionProvider } from "@/providers/motion-provider";

it("keeps drafts while collapsing and makes collapsed content inaccessible", () => {
  render(<MotionProvider><MotionDisclosure title="Transform" defaultOpen>
    <label>Position<Input defaultValue="100" /></label>
  </MotionDisclosure></MotionProvider>);
  const trigger = screen.getByRole("button", { name: "Transform" });
  fireEvent.change(screen.getByRole("textbox", { name: "Position" }), { target: { value: "320" } });
  fireEvent.click(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("textbox", { name: "Position" })).toBeNull();
  const region = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
  expect(region?.hasAttribute("inert")).toBe(true);
  fireEvent.click(trigger);
  expect(screen.getByRole("textbox", { name: "Position" })).toHaveProperty("value", "320");
  expect(region?.hasAttribute("inert")).toBe(false);
});

it("disables expansion when its editing context is busy", () => {
  render(<MotionDisclosure title="Keyframes" disabled><p>Keys</p></MotionDisclosure>);
  const trigger = screen.getByRole("button", { name: "Keyframes" });
  fireEvent.click(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
});
