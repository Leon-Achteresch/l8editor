import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domAnimation } from "motion/react";
import { beforeEach, expect, it, vi } from "vitest";
import { commitEditorDrafts } from "../../lib/editor-draft-commit";
import type { PropertyContext, PropertyValue } from "../types/properties";
import { PropertyExpression } from "./PropertyExpression";
import { addExpression } from "./lib/expression-command";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../../lib/engine", async (original) => ({ ...await original<object>(), engineCall: mocks.engineCall }));

const property: PropertyValue = { uid: 8, path: "transform/position", name: "Position", type: "vec2", value: [0, 0], keys: [], expression: "wiggle(2, 30)" };
const execute = vi.fn();
const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 10, start: 0, stretch: 100, busy: false, execute };
const target = { comp: 1, layer: 2, path: "transform/position" };

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  mocks.engineCall.mockReset().mockResolvedValue({});
});

function setup() {
  render(<QueryClientProvider client={new QueryClient()}><LazyMotion features={domAnimation}><div className="editor"><PropertyExpression property={property} expression="wiggle(2, 30)" context={context} /></div></LazyMotion></QueryClientProvider>);
  return screen.getByRole("textbox", { name: "Position Expression" });
}

it("saves an edited expression with Ctrl+Enter", () => {
  const field = setup();
  fireEvent.change(field, { target: { value: "loopOut()" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  expect(execute).toHaveBeenCalledExactlyOnceWith("prop.setExpression", { ...target, expression: "loopOut()" });
});

it("hands an unsaved expression to a save of the whole project", async () => {
  const field = setup();
  fireEvent.change(field, { target: { value: "time * 10" } });
  await commitEditorDrafts();
  expect(execute).toHaveBeenCalledExactlyOnceWith("prop.setExpression", { ...target, expression: "time * 10" });
});

it("sends a saved expression only once while the panel still shows the old one", async () => {
  const field = setup();
  fireEvent.change(field, { target: { value: "time" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  await commitEditorDrafts();
  expect(execute).toHaveBeenCalledTimes(1);
});

it("removes the expression only on request", async () => {
  setup();
  expect(execute).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Expression entfernen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("prop.setExpression", { ...target, expression: "" });
});

it("shows why an expression does not run", async () => {
  mocks.engineCall.mockResolvedValue({ expressionError: "Error: ReferenceError: wigle is not defined" });
  setup();
  expect((await screen.findByRole("alert")).textContent).toBe("„wigle“ ist nicht bekannt. Schreibweise prüfen.");
});

it("never sends the toggling form when adding", async () => {
  await addExpression(property, context);
  expect(execute).toHaveBeenCalledExactlyOnceWith("prop.setExpression", { ...target, enabled: true });
});
