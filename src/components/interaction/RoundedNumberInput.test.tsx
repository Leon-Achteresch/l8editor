import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { RoundedNumberInput } from "./RoundedNumberInput";

const changed = vi.fn();

function Field() {
  const [value, setValue] = useState<number | "">(86.39999999999999);
  return <RoundedNumberInput aria-label="Größe" value={value} onChange={(event) => { changed(event.target.valueAsNumber); setValue(Number.isNaN(event.target.valueAsNumber) ? "" : event.target.valueAsNumber); }} />;
}

it("rounds a stored value, steps and types from the exact one and changes nothing on its own", async () => {
  const user = userEvent.setup();
  render(<Field />);
  const field = screen.getByRole("spinbutton", { name: "Größe" });
  expect(field).toHaveProperty("value", "86.4");
  await user.click(field);
  expect(field).toHaveProperty("value", "86.39999999999999");
  await user.tab();
  expect(field).toHaveProperty("value", "86.4");
  expect(changed).not.toHaveBeenCalled();
  await user.clear(field);
  await user.type(field, "12.34567");
  expect(field).toHaveProperty("value", "12.34567");
  expect(changed).toHaveBeenLastCalledWith(12.34567);
  await user.tab();
  expect(field).toHaveProperty("value", "12.346");
});

it("replaces the whole number when typing right after tabbing into the field", async () => {
  const user = userEvent.setup();
  render(<Field />);
  await user.tab();
  await user.keyboard("3");
  expect(changed).toHaveBeenLastCalledWith(3);
});
