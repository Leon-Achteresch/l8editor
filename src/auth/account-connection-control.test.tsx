import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { AccountConnectionControl } from "./account-connection-control";

it("keeps the existing account control operable across reconnect, disconnect and recovery", async () => {
  const user = userEvent.setup();
  const open = vi.fn();
  const control = <Button onClick={open}>Account menu</Button>;
  const { rerender } = render(<AccountConnectionControl status="ready">{control}</AccountConnectionControl>);
  const account = screen.getByRole("button", { name: "Account menu" });
  expect(screen.queryByRole("status")).toBeNull();
  rerender(<AccountConnectionControl status="reconnecting">{control}</AccountConnectionControl>);
  expect(screen.getByRole("status", { name: "Kontoverbindung" }).textContent).toBe("Verbindung wird wiederhergestellt …");
  expect(screen.getByRole("button", { name: "Account menu" })).toBe(account);
  await user.click(account);
  expect(open).toHaveBeenCalledOnce();
  rerender(<AccountConnectionControl status="disconnected">{control}</AccountConnectionControl>);
  expect(screen.getByRole("status").textContent).toBe("Backend-Verbindung unterbrochen.");
  expect(screen.queryByRole("button", { name: "Abmelden" })).toBeNull();
  rerender(<AccountConnectionControl status="ready">{control}</AccountConnectionControl>);
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole("button", { name: "Account menu" })).toBe(account);
});

it("explains the connection indicator when the account button receives keyboard focus", async () => {
  const user = userEvent.setup();
  render(<AccountConnectionControl status="disconnected"><Button>Account menu</Button></AccountConnectionControl>);
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Account menu" }));
  await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("Lokales Bearbeiten bleibt möglich."));
});
