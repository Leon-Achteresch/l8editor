import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { DevPage } from "./DevPage";

vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a> }));

it("switches between four tooltip designs and opens the live tooltip with keyboard focus", async () => {
  const user = userEvent.setup();
  render(<DevPage />);
  expect(screen.getByRole("tab", { name: /01Kompakt/ }).getAttribute("aria-selected")).toBe("true");
  for (const name of ["Studio", "Shortcut", "Kontext"]) {
    await user.click(screen.getByRole("tab", { name: new RegExp(name) }));
    expect(screen.getByRole("heading", { name })).toBeTruthy();
  }
  await user.tab();
  await user.tab();
  screen.getByRole("button", { name: "Tooltip testen" }).focus();
  expect(await screen.findByRole("tooltip")).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("tooltip")).toBeNull();
});
