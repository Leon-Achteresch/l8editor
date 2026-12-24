import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { NumericVector } from "./NumericVector";

it("shortens the shown number but replaces the whole exact value when typing after Tab", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<NumericVector name="Position" value={[183.624, 2, 3]} busy={false} onChange={onChange} />);
  const x = screen.getByRole<HTMLInputElement>("spinbutton", { name: "Position X" });
  expect(x.value).toBe("183.6");
  await user.tab();
  expect(x.value).toBe("183.624");
  expect(onChange).not.toHaveBeenCalled();
  await user.keyboard("5");
  expect(onChange).toHaveBeenLastCalledWith("[5,2,3]");
});
