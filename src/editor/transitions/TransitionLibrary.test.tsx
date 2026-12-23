import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { TransitionLibrary } from "./TransitionLibrary";
import type { TransitionLibraryProps } from "./types/transition-library";

const execute = vi.fn();
const preferences: Record<string, unknown> = {};
const saved = vi.fn();
let client = new QueryClient();

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  saved.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  Object.assign(preferences, {
    "general.defaultTransition": "dissolve", "general.defaultTransitionDirection": "right",
    "general.defaultTransitionCurve": "linear", "general.defaultTransitionSeconds": 1,
  });
  Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
  mockIPC((_command, args) => {
    const { command, params } = args as { command: string; params: { key?: string; values?: Record<string, unknown> } };
    if (command === "prefs.get" && params.key) return preferences[params.key];
    if (command === "prefs.set") { saved(params.values); return null; }
    throw new Error("Unerwartete IPC");
  });
});
afterEach(() => { clearMocks(); client.clear(); document.body.replaceChildren(); });

async function open(props: Partial<TransitionLibraryProps> = {}) {
  render(<MotionProvider><QueryClientProvider client={client}>
    <TransitionLibrary execute={execute} busy={false} frameRate={25} selectedCount={2} active {...props} />
  </QueryClientProvider></MotionProvider>);
  await screen.findByRole("button", { name: "Überblendung, Standard" });
  return userEvent.setup();
}

it("lists all transitions and applies the chosen one to the selection", async () => {
  const user = await open();
  expect(screen.getAllByRole("listitem")).toHaveLength(8);
  await user.click(screen.getByRole("button", { name: "Wischen" }));
  expect(screen.getByRole("combobox", { name: "Richtung" })).toBeTruthy();
  const duration = screen.getByRole("spinbutton");
  await user.clear(duration);
  await user.type(duration, "0.5");
  await user.click(screen.getByRole("button", { name: "Auf Auswahl anwenden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("transition.apply", { edge: "both", kind: "wipe", direction: "right", curve: "linear", duration: 0.5 });
});

it("needs a selection and a valid duration", async () => {
  const user = await open({ selectedCount: 0 });
  expect(screen.getByRole("button", { name: "Auf Auswahl anwenden" })).toHaveProperty("disabled", true);
  await user.clear(screen.getByRole("spinbutton"));
  expect(screen.getByRole("button", { name: "Als Standard" })).toHaveProperty("disabled", true);
});

it("saves the default for the shortcut", async () => {
  const user = await open();
  await user.click(screen.getByRole("button", { name: "Zoom" }));
  await user.click(screen.getByRole("button", { name: "Als Standard" }));
  await waitFor(() => expect(saved).toHaveBeenCalledExactlyOnceWith({
    "general.defaultTransition": "zoom", "general.defaultTransitionDirection": "right",
    "general.defaultTransitionCurve": "linear", "general.defaultTransitionSeconds": 1,
  }));
  expect(await screen.findByRole("button", { name: "Zoom, Standard" })).toBeTruthy();
});

function clipAt() {
  const clip = document.body.appendChild(document.createElement("div"));
  Object.assign(clip.dataset, { transitionClip: "9", transitionLength: "4" });
  vi.spyOn(clip, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 10, 400, 20));
  document.elementsFromPoint = (x, y) => x >= 100 && x <= 500 && y >= 10 && y <= 30 ? [clip] : [];
}

it("drops a dragged transition on the nearer clip edge", async () => {
  await open({ selectedCount: 0 });
  clipAt();
  const tile = screen.getByRole("button", { name: "Schieben" });
  fireEvent.pointerDown(tile, { pointerId: 1, button: 0, clientX: 10, clientY: 200 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 470, clientY: 20 });
  expect(document.querySelector<HTMLElement>(".transition-drag-target")?.style.left).toBe("400px");
  await act(async () => { fireEvent.pointerUp(window, { pointerId: 1, clientX: 470, clientY: 20 }); });
  expect(execute).toHaveBeenCalledExactlyOnceWith("transition.apply", { edges: [{ layer: 9, edge: "end" }], kind: "push", direction: "right", curve: "linear", duration: 1 });
  expect(document.querySelector(".transition-drag")).toBeNull();
});

it("keeps the text of the app from being selected only while a transition is dragged", async () => {
  await open();
  clipAt();
  expect(fireEvent(document.body, new Event("selectstart", { bubbles: true, cancelable: true }))).toBe(true);
  fireEvent.pointerDown(screen.getByRole("button", { name: "Schieben" }), { pointerId: 1, button: 0, clientX: 10, clientY: 200 });
  expect(fireEvent(document.body, new Event("selectstart", { bubbles: true, cancelable: true }))).toBe(false);
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 200 });
  expect(fireEvent(document.body, new Event("selectstart", { bubbles: true, cancelable: true }))).toBe(true);
});

it("does nothing when a drag ends elsewhere, is cancelled with Escape or was only a click", async () => {
  await open();
  clipAt();
  const tile = screen.getByRole("button", { name: "Schieben" });
  const start = () => fireEvent.pointerDown(tile, { pointerId: 1, button: 0, clientX: 10, clientY: 200 });
  start();
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 200 });
  start();
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 700, clientY: 20 });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 700, clientY: 20 });
  start();
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: 20 });
  fireEvent.keyDown(window, { key: "Escape" });
  expect(document.querySelector(".transition-drag")).toBeNull();
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: 20 });
  expect(execute).not.toHaveBeenCalled();
});
