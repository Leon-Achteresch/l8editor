import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Input } from "@/components/ui/input";
import { MotionDisclosure } from "./MotionDisclosure";
import { MotionProvider } from "@/providers/motion-provider";

it("defers unopened lazy content and retains its draft after the first expansion", () => {
  const Content = vi.fn(() => <label>Name<Input defaultValue="Title" /></label>);
  render(<MotionProvider><MotionDisclosure lazy title="Text"><Content /></MotionDisclosure></MotionProvider>);
  expect(Content).not.toHaveBeenCalled();
  const trigger = screen.getByRole("button", { name: "Text" });
  fireEvent.click(trigger);
  const input = screen.getByRole("textbox", { name: "Name" });
  fireEvent.change(input, { target: { value: "Updated" } });
  fireEvent.click(trigger);
  expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
  fireEvent.click(trigger);
  expect(screen.getByRole("textbox", { name: "Name" })).toBe(input);
  expect(input).toHaveProperty("value", "Updated");
});

it("includes initially open lazy content immediately and preserves eager form fields by default", () => {
  render(<MotionDisclosure lazy defaultOpen title="Transform"><Input aria-label="Position" /></MotionDisclosure>);
  expect(screen.getByRole("textbox", { name: "Position" })).toBeTruthy();
  const { container } = render(<MotionDisclosure title="Advanced"><Input aria-label="Format" /></MotionDisclosure>);
  expect(container.querySelector('input[aria-label="Format"]')).toBeTruthy();
});
