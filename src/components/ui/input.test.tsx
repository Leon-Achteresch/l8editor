import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Input } from "./input";

it("forwards refs, native events and focus", () => {
  const ref = createRef<HTMLInputElement>();
  const onChange = vi.fn();
  render(<Input ref={ref} aria-label="Name" onChange={onChange} />);
  const input = screen.getByRole("textbox", { name: "Name" });
  expect(ref.current).toBe(input);
  fireEvent.change(input, { target: { value: "Second" } });
  expect(ref.current?.value).toBe("Second");
  expect(onChange).toHaveBeenCalledOnce();
  ref.current?.focus();
  expect(document.activeElement).toBe(input);
});

it("preserves checkbox behavior without text-field dimensions", () => {
  render(<Input type="checkbox" aria-label="Loop" defaultChecked />);
  const input = screen.getByRole("checkbox", { name: "Loop" });
  expect(input).toHaveProperty("checked", true);
  expect(input.className).not.toContain("w-full");
  fireEvent.click(input);
  expect(input).toHaveProperty("checked", false);
});

it.each(["range", "color", "hidden", "radio"])("preserves %s field styles and attributes", (type) => {
  const { container } = render(<Input type={type} disabled className="custom-field" />);
  const input = container.querySelector("input");
  expect(input?.type).toBe(type);
  expect(input?.disabled).toBe(true);
  expect(input?.className).toContain("custom-field");
  expect(input?.className).not.toContain("px-2.5");
});
