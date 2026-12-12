import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { FileButton } from "./FileButton";

it("shows the chosen file name and hands the file over", async () => {
  const user = userEvent.setup();
  const onFile = vi.fn();
  render(<FileButton label="CSV-Datei" accept=".csv" onFile={onFile} />);
  expect(screen.getByRole("button", { name: "Datei wählen …" })).toBeTruthy();
  const file = new File(["id\n1"], "rows.csv", { type: "text/csv" });
  await user.upload(screen.getByLabelText("CSV-Datei"), file);
  expect(onFile).toHaveBeenCalledWith(file);
  expect(screen.getByRole("button", { name: "rows.csv" })).toBeTruthy();
});
