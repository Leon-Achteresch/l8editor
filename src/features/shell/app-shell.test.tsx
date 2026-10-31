import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";

it("navigates to editor panels and exposes appearance settings", async () => {
  const user = userEvent.setup();
  const scroll = vi.fn();
  render(<AppShell><section className="project-panel" aria-label="Projektinhalt">Medien</section></AppShell>);
  const panel = screen.getByRole("region", { name: "Projektinhalt" });
  panel.scrollIntoView = scroll;
  await user.click(screen.getByRole("button", { name: "Projekt und Medien" }));
  expect(document.activeElement).toBe(panel);
  expect(scroll).toHaveBeenCalled();
  expect(screen.queryByRole("combobox", { name: "Appearance" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Einstellungen" }));
  expect(screen.getByRole("combobox", { name: "Appearance" })).toBeTruthy();
});

it("filters workspace search results and handles empty results", async () => {
  const user = userEvent.setup();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) { this.open = true; } });
  render(<AppShell>Editor</AppShell>);
  await user.click(screen.getByRole("button", { name: "Arbeitsbereich durchsuchen …" }));
  await user.type(screen.getByRole("textbox", { name: "Arbeitsbereich durchsuchen" }), "xyz");
  expect(screen.getByRole("status").textContent).toContain("Keine passenden Bereiche");
  await user.click(screen.getByRole("button", { name: "Suche schließen" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
});
