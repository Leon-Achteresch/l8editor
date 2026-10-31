import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { StudioSelect } from "./StudioSelect";

const options = [{ value: "", label: "Keine" }, { value: 42, label: "Ebene" }];

it("selects numeric IDs by keyboard and supports an explicit empty choice", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const { container, rerender } = render(<StudioSelect aria-label="Ebene" value="" options={options} onValueChange={change} />);
  expect(container.querySelector('select')).toBeNull();
  expect(screen.getByRole("combobox").textContent).toContain("Keine");
  await user.tab();
  await user.keyboard("{ArrowDown}{End}{Enter}");
  expect(change).toHaveBeenLastCalledWith("42");
  rerender(<StudioSelect aria-label="Ebene" value={42} options={options} onValueChange={change} />);
  await user.keyboard("{ArrowDown}{Home}{Enter}");
  expect(change).toHaveBeenLastCalledWith("");
});

it("disables the trigger without submitting its form", async () => {
  const user = userEvent.setup();
  const submit = vi.fn();
  render(<form onSubmit={submit}><StudioSelect aria-label="Gesperrt" value="" options={options} disabled onValueChange={vi.fn()} /></form>);
  const trigger = screen.getByRole("combobox", { name: "Gesperrt" });
  expect(trigger.hasAttribute("disabled")).toBe(true);
  await user.click(trigger);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(submit).not.toHaveBeenCalled();
});
