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

it("defers large option lists until interaction and supports typeahead on the closed field", async () => {
  const user = userEvent.setup();
  const change = vi.fn(), load = vi.fn(() => options);
  render(<StudioSelect aria-label="Eltern" value="" options={{ currentLabel: "Keine", load }} onValueChange={change} />);
  const trigger = screen.getByRole("combobox", { name: "Eltern" });
  expect(trigger.textContent).toBe("Keine");
  expect(load).not.toHaveBeenCalled();
  await user.tab();
  await user.keyboard("e");
  expect(change).toHaveBeenCalledWith("42");
  expect(screen.queryByRole("listbox")).toBeNull();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("option", { name: "Ebene" })).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(trigger);
});

it("blocks selection when a field becomes disabled with its menu already open", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const { rerender } = render(<form><StudioSelect aria-label="Ebene" value="" options={options} onValueChange={change} /></form>);
  await user.click(screen.getByRole("combobox"));
  expect(screen.getByRole("listbox")).toBeTruthy();
  rerender(<form><StudioSelect aria-label="Ebene" value="" options={options} disabled onValueChange={change} /></form>);
  await user.click(screen.getByRole("option", { name: "Ebene" }));
  expect(change).not.toHaveBeenCalled();
});
