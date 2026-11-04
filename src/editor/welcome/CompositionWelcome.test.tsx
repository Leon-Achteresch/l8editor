import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domAnimation } from "motion/react";
import { expect, it, vi } from "vitest";
import { CompositionWelcome } from "./CompositionWelcome";

function renderWelcome(hasProject = false, busy = false) {
  const actions = { onNewProject: vi.fn(), onCreate: vi.fn(), onBrowse: vi.fn(), onDemo: vi.fn() };
  render(<LazyMotion features={domAnimation}><CompositionWelcome hasProject={hasProject} busy={busy} {...actions} /></LazyMotion>);
  return actions;
}

it("keeps all launch actions available alongside the animated film", async () => {
  const actions = renderWelcome();
  const user = userEvent.setup();
  expect(screen.getByRole("heading", { name: "Gib deiner Idee Bewegung." })).toBeTruthy();
  expect(screen.getByRole("figure", { name: /Out of frame:/ })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Neues Projekt" }));
  await user.click(screen.getByRole("button", { name: "Projekte öffnen" }));
  await user.click(screen.getByRole("button", { name: "Demo entdecken" }));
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

it("allows the film to be paused and resumed by keyboard", async () => {
  renderWelcome();
  const user = userEvent.setup();
  screen.getByRole("button", { name: "Animation pausieren" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "Animation abspielen" }).getAttribute("aria-pressed")).toBe("true");
  await user.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "Animation pausieren" }).getAttribute("aria-pressed")).toBe("false");
});

it("disables the launch actions while the editor is busy", () => {
  renderWelcome(true, true);
  for (const button of screen.getAllByRole("button")) expect(button.hasAttribute("disabled")).toBe(true);
});
