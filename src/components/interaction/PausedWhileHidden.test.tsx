import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { PausedWhileHidden } from "./PausedWhileHidden";

it("tells its content that it is hidden and then leaves it alone until it returns", () => {
  const panel = (active: boolean, text: string) => <PausedWhileHidden active={active}><p>{text}</p></PausedWhileHidden>;
  const { rerender } = render(panel(true, "sichtbar"));
  rerender(panel(false, "verborgen"));
  expect(screen.getByText("verborgen")).toBeTruthy();
  rerender(panel(false, "neue Daten"));
  expect(screen.queryByText("neue Daten")).toBeNull();
  rerender(panel(true, "neue Daten"));
  expect(screen.getByText("neue Daten")).toBeTruthy();
});
