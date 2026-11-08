import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { AuthShell } from "./auth-shell";

it("keeps the account form in focus with one home link and no motion controls", () => {
  render(<AuthShell><form aria-label="Sign in"><label>Email<Input type="email" /></label></form></AuthShell>);

  const account = screen.getByRole("region", { name: "Your studio account" });
  expect(within(account).getByRole("form", { name: "Sign in" })).toBeTruthy();
  expect(within(account).getByRole("textbox", { name: "Email" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "l8 editor home" }).getAttribute("href")).toBe("/");
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.queryByRole("slider")).toBeNull();
});

it("preserves loading and error content inside the focused account region", () => {
  const { rerender } = render(<AuthShell><p role="status">Konto wird verbunden …</p></AuthShell>);
  expect(screen.getByRole("status").textContent).toBe("Konto wird verbunden …");

  rerender(<AuthShell><section role="alert"><h2>Erneut verbinden.</h2><Button variant="ghost">Abmelden</Button></section></AuthShell>);
  const account = screen.getByRole("region", { name: "Your studio account" });
  expect(within(account).getByRole("alert")).toBeTruthy();
  expect(within(account).getByRole("button", { name: "Abmelden" })).toBeTruthy();
});
