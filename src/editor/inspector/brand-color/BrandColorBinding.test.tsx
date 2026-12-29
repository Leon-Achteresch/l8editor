import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { PropertyField } from "../PropertyField";
import { brandFixtureExpression, brandFixtureExisting, brandFixtureFill, brandFixturePlan, brandFixtureRole, brandFixtureTarget, brandFixtureTargetName } from "./test/brand-fixture";
import type { PropertyContext } from "../types/properties";

const execute = vi.fn();
const ipc = vi.fn();
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const context: PropertyContext = {
  projectGeneration: 1, revision: 2, comp: 1, layer: 2, layerName: "Titelmarke", time: 0,
  frameRate: 25, duration: 10, start: 0, stretch: 100, busy: false, selectedLayerCount: 1, execute,
};

const launcher = () => screen.getByRole("button", { name: "Farbe mit Markenfarbe verknüpfen" });

function view(next: Partial<PropertyContext> = {}, property = brandFixtureFill) {
  return <QueryClientProvider client={client}><MotionProvider>
    <div className="editor"><PropertyField property={property} context={{ ...context, ...next }} /></div>
  </MotionProvider></QueryClientProvider>;
}

beforeEach(() => {
  Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
  execute.mockReset().mockResolvedValue(true);
  ipc.mockReset().mockImplementation(({ command, params }) => {
    if (command === "color.roles") return { target: brandFixtureTarget, targetName: brandFixtureTargetName, roles: [brandFixtureRole] };
    if (command === "color.rolePlan") return brandFixturePlan(params.choice);
    if (command === "prop.get") return { uid: 6, layer: 2, expression: brandFixtureExpression, evaluated: [0, 1, 0, 1] };
    throw new Error("Unerwartete IPC");
  });
  mockIPC((command, args) => {
    if (command !== "l8engine_call") throw new Error("Unerwarteter IPC-Aufruf");
    return ipc(args);
  });
});

afterEach(() => { clearMocks(); client.clear(); });

async function choose(option: string | RegExp) {
  const user = userEvent.setup();
  launcher().focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("combobox", { name: "Farbrolle" }));
  await user.click(await screen.findByRole("option", { name: option }));
  return user;
}

it("previews an explicitly chosen existing role and sends the unchanged plan only on confirmation", async () => {
  render(view());
  expect(ipc).not.toHaveBeenCalled();
  const user = await choose(/Akzent · Titelmarke/);
  expect(screen.queryByRole("button", { name: "Verknüpfen" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Vorschau prüfen" }));
  await screen.findByText("Gebundener Wert");
  expect(ipc).toHaveBeenCalledWith({ command: "color.rolePlan", params: { target: brandFixtureTarget, choice: brandFixtureExisting } });
  expect(screen.getByText("#0000FF")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await user.dblClick(screen.getByRole("button", { name: "Verknüpfen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("color.bindRole", { expectedPlan: brandFixturePlan(brandFixtureExisting), confirmBinding: true });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("validates new role input, invalidates the preview when edited and restores focus on Escape", async () => {
  render(view());
  const user = await choose("Neue Rolle anlegen …");
  const preview = () => screen.getByRole("button", { name: "Vorschau prüfen" });
  expect(preview()).toHaveProperty("disabled", true);
  await user.type(screen.getByRole("textbox", { name: "Rollenname" }), "Primär");
  await user.type(screen.getByRole("textbox", { name: "RGB-Hex" }), "#123456");
  await user.click(preview());
  expect(await screen.findByText("#123456")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "RGB-Hex" }), { target: { value: "#987654" } });
  expect(preview()).toHaveProperty("disabled", false);
  expect(screen.queryByText("Gebundener Wert")).toBeNull();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(launcher()));
  expect(execute).not.toHaveBeenCalled();
});

it("drops a late plan after project or layer selection changes", async () => {
  let resolve: (value: unknown) => void = () => {};
  const { rerender } = render(view());
  const user = await choose(/Akzent · Titelmarke/);
  ipc.mockImplementationOnce(() => new Promise((reply) => { resolve = reply; }));
  await user.click(screen.getByRole("button", { name: "Vorschau prüfen" }));
  rerender(view({ projectGeneration: 2, selectedLayerCount: 2 }));
  await act(async () => resolve(brandFixturePlan(brandFixtureExisting)));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(launcher()).toHaveProperty("disabled", true);
  expect(execute).not.toHaveBeenCalled();
});

it("rejects mismatched engine previews and asks for a new plan on failed apply", async () => {
  render(view());
  const user = await choose(/Akzent · Titelmarke/);
  const plan = brandFixturePlan(brandFixtureExisting);
  ipc.mockResolvedValueOnce({ ...plan, target: { ...plan.target, prop: 7 } });
  const preview = () => screen.getByRole("button", { name: "Vorschau prüfen" });
  await user.click(preview());
  expect((await screen.findByRole("alert")).textContent).toContain("Ungültige Vorschau");
  expect(execute).not.toHaveBeenCalled();
  await user.click(preview());
  execute.mockResolvedValueOnce(false);
  await user.click(await screen.findByRole("button", { name: "Verknüpfen" }));
  expect((await screen.findByRole("alert")).textContent).toContain("erneut");
  expect(preview()).toBeTruthy();
});

it("keeps existing expressions and keyed colors out of binding and shows native evaluated updates for owned links", async () => {
  const { rerender } = render(view({}, { ...brandFixtureFill, expression: "value" }));
  const binding = () => screen.queryByRole("button", { name: /mit Markenfarbe/ });
  expect(binding()).toBeNull();
  expect(ipc).not.toHaveBeenCalledWith(expect.objectContaining({ command: expect.stringMatching(/^color\./) }));
  rerender(view({}, { ...brandFixtureFill, keys: [{ time: 0, value: [0, 0, 1, 1], in: "Linear", out: "Linear" }] }));
  expect(binding()).toBeNull();
  const bound = { ...brandFixtureFill, expression: brandFixtureExpression };
  rerender(view({}, bound));
  expect(await screen.findByText("#00FF00")).toBeTruthy();
  expect(screen.getByRole("spinbutton", { name: "Farbe B" })).toHaveProperty("value", "1");
  ipc.mockResolvedValueOnce({ uid: 6, layer: 2, expression: brandFixtureExpression, evaluated: [1, 0, 0, 1] });
  rerender(view({ revision: 3 }, bound));
  expect(await screen.findByText("#FF0000")).toBeTruthy();
  expect(binding()).toBeNull();
  expect(ipc).toHaveBeenLastCalledWith({ command: "prop.get", params: { ...brandFixtureTarget, time: 0 } });
});
