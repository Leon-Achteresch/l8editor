import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domAnimation } from "motion/react";
import { expect, it, vi } from "vitest";
import { CompositionWelcome } from "./CompositionWelcome";

function renderWelcome(hasProject = false, busy = false) {
  const actions = { onNewProject: vi.fn(), onCreate: vi.fn(), onBrowse: vi.fn(), onDemo: vi.fn(), onFirstSteps: vi.fn(), onAddons: vi.fn() };
  render(<LazyMotion features={domAnimation}><CompositionWelcome hasProject={hasProject} busy={busy} {...actions} /></LazyMotion>);
  return actions;
}

it("keeps all launch actions available alongside the illustration", async () => {
  const actions = renderWelcome();
  const user = userEvent.setup();
  expect(screen.getByRole("heading", { name: "Gib deiner Idee Bewegung." })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Neues Projekt" }));
  await user.click(screen.getByRole("button", { name: "Projekte öffnen" }));
  await user.click(screen.getByRole("button", { name: "Demo entdecken" }));
  await user.click(screen.getByRole("button", { name: "Mit Add-on starten" }));
  expect(actions.onAddons).toHaveBeenCalledOnce();
  expect(actions.onNewProject).toHaveBeenCalledOnce();
  expect(actions.onBrowse).toHaveBeenCalledOnce();
  expect(actions.onDemo).toHaveBeenCalledOnce();
  expect(actions.onCreate).not.toHaveBeenCalled();
});

it("preserves continue and add-composition actions for an open project", async () => {
  const actions = renderWelcome(true);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Projekt fortsetzen" }));
  await user.click(screen.getByRole("button", { name: "Komposition im Projekt ergänzen" }));
  expect(actions.onBrowse).toHaveBeenCalledOnce();
  expect(actions.onCreate).toHaveBeenCalledOnce();
  expect(actions.onNewProject).not.toHaveBeenCalled();
});

it("disables the launch actions while the editor is busy", () => {
  renderWelcome(true, true);
  for (const button of screen.getAllByRole("button")) expect(button.hasAttribute("disabled")).toBe(true);
});

it("invites on the first visit once and offers the first steps again later", async () => {
  const user = userEvent.setup();
  const actions = renderWelcome();
  expect(screen.getByRole("heading", { name: "Zum ersten Mal hier?" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Später" }));
  expect(screen.queryByRole("heading", { name: "Zum ersten Mal hier?" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Erste Schritte" }));
  expect(actions.onFirstSteps).toHaveBeenCalledOnce();
});

it("does not invite people who already have projects", () => {
  localStorage.setItem("l8.recent-projects", JSON.stringify([{ path: "C:/Film.l8", openedAt: 1 }]));
  renderWelcome();
  expect(screen.queryByRole("heading", { name: "Zum ersten Mal hier?" })).toBeNull();
  expect(screen.getByRole("button", { name: "Erste Schritte" })).toBeTruthy();
});
