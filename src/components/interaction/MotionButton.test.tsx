import type { FormEvent } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MotionButton } from "./MotionButton";

it("preserves native form submission and disabled behavior", () => {
  const submit = vi.fn((event: FormEvent) => event.preventDefault());
  const click = vi.fn();
  render(<form onSubmit={submit}><MotionButton type="submit">Apply</MotionButton>
    <MotionButton type="button" disabled onClick={click}>Undo</MotionButton></form>);
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(submit).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(click).not.toHaveBeenCalled();
});
