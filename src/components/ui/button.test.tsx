import type { FormEvent } from "react";
import userEvent from "@testing-library/user-event";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";

it("preserves native form submission and disabled behavior", () => {
  const submit = vi.fn((event: FormEvent) => event.preventDefault());
  const click = vi.fn();
  render(<form onSubmit={submit}><Button type="submit">Apply</Button>
    <Button type="button" disabled onClick={click}>Undo</Button></form>);
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(submit).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(click).not.toHaveBeenCalled();
});

it("composes a single accessible link through asChild", () => {
  render(<Button asChild variant="outline"><a href="/settings">Settings</a></Button>);
  const link = screen.getByRole("link", { name: "Settings" });
  expect(link.getAttribute("href")).toBe("/settings");
  expect(link.getAttribute("data-slot")).toBe("button");
  expect(screen.queryByRole("button")).toBeNull();
});

it("requires an explicit submit action inside a form", async () => {
  const user = userEvent.setup();
  const submit = vi.fn((event: FormEvent) => event.preventDefault());
  render(<form onSubmit={submit}><Button>Abbrechen</Button><Button type="submit">Speichern</Button></form>);
  await user.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(submit).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(submit).toHaveBeenCalledOnce();
});
