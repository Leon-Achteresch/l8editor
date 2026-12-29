import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domMax } from "motion/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AddonDialog } from "./AddonDialog";
import { AddonsPanel } from "./AddonsPanel";
import { addonPlanSchema } from "./lib/addon-preview";
import { HIGHLIGHT, PLAN, POLL, ZOOM } from "./test/addons";
import type { AddonPreviewEvents, AddonPreviewRequest } from "./types/addon-preview";
import type { AddonTarget } from "./types/addon-catalog";

const engine = vi.hoisted(() => ({ call: vi.fn(), preview: vi.fn(), stop: vi.fn() }));
vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), engineCall: engine.call }));
vi.mock("./lib/addon-preview", async (original) => ({ ...await original<typeof import("./lib/addon-preview")>(), renderAddonPreview: engine.preview, stopAddonPreview: engine.stop }));

const values = { text: "Hallo Welt", color: "#ffd84a", startSpeed: 2, trail: false, background: "#16161d", format: "fit" };
let edited = false;
let placed = false;
let start: Record<string, unknown> = {};
let plan = PLAN;

beforeEach(() => {
  edited = false;
  placed = false;
  start = {};
  plan = PLAN;
  engine.call.mockReset().mockImplementation((command: string, params: { id?: string }) => Promise.resolve(
    command === "addon.list" ? [HIGHLIGHT, POLL, ZOOM]
      : params.id === "poll" ? { id: "poll", comp: null, placed, edited, values: { options: [{ text: "Ja", share: 1 }, { text: "Nein", share: 2 }], format: "fit" } }
        : { id: "highlight", comp: null, placed, edited, values: params.id === undefined ? values : { ...values, ...start } }));
  engine.preview.mockReset().mockImplementation((_: AddonPreviewRequest, events: AddonPreviewEvents) => {
    events.onPlan(addonPlanSchema.parse(plan));
    return Promise.resolve(true);
  });
  engine.stop.mockReset().mockResolvedValue(undefined);
});

function show(target: AddonTarget, comp: number | null = 1) {
  const execute = vi.fn().mockResolvedValue(true);
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><LazyMotion features={domMax}>
    <AddonDialog target={target} start={{ comp }} items={[]} busy={false} engineError="Kein Platz" execute={execute} onClose={onClose} />
  </LazyMotion></QueryClientProvider>);
  return { execute, onClose, unmount: view.unmount };
}

it("lists add-ons with search and opens the chosen one", async () => {
  const user = userEvent.setup();
  const onOpen = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LazyMotion features={domMax}><AddonsPanel active onOpen={onOpen} /></LazyMotion></QueryClientProvider>);
  await screen.findByRole("button", { name: "Abstimmung" });
  await user.type(screen.getByRole("textbox", { name: "Add-ons suchen" }), "marker");
  expect(screen.queryByRole("button", { name: "Abstimmung" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Text-Highlight" }));
  expect(onOpen).toHaveBeenCalledExactlyOnceWith({ id: "highlight" });
  await user.type(screen.getByRole("textbox", { name: "Add-ons suchen" }), "xyz");
  await user.click(screen.getByRole("button", { name: "Alle anzeigen" }));
  expect(screen.getByRole("button", { name: "Abstimmung" })).toBeTruthy();
});

it("says in plain words when the list is unreadable", async () => {
  engine.call.mockResolvedValue([{ id: "highlight" }]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LazyMotion features={domMax}><AddonsPanel active onOpen={vi.fn()} /></LazyMotion></QueryClientProvider>);
  expect((await screen.findByRole("alert")).textContent).toContain("Die Add-ons ließen sich nicht lesen.");
});

it("asks for a picture that has no example", async () => {
  engine.call.mockImplementation((command: string) => Promise.resolve(command === "addon.list" ? [ZOOM] : { id: "zoom", comp: null, placed: false, edited: false, values: { picture: null, format: "fit" } }));
  show({ id: "zoom" });
  expect(await screen.findByText("Es fehlt noch: Bild.")).toBeTruthy();
});

it("inserts with one command and closes", async () => {
  const user = userEvent.setup();
  const { execute, onClose } = show({ id: "highlight" });
  const text = await screen.findByRole("textbox", { name: "Text" });
  await user.clear(text);
  await user.type(text, "Neu");
  await screen.findByText("Im Video ab 3 s");
  await user.click(screen.getByRole("button", { name: "Einfügen" }));
  expect(execute.mock.calls).toEqual([["addon.create", { id: "highlight", extend: true, values: { ...values, text: "Neu" } }], ["time.set", { time: PLAN.start + 1 }]]);
  expect(onClose).toHaveBeenCalledOnce();
});

it("blocks an empty required field and names it", async () => {
  const user = userEvent.setup();
  const { execute } = show({ id: "highlight" });
  await user.clear(await screen.findByRole("textbox", { name: "Text" }));
  expect(screen.getByRole("button", { name: "Einfügen" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByText("Es fehlt noch: Text.")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
});

it("changes an existing add-on in place and warns about edits by hand", async () => {
  edited = true;
  const user = userEvent.setup();
  const { execute } = show({ id: "highlight", comp: 4, layer: 9 });
  await screen.findByText(/von Hand geändert/);
  expect(engine.call).toHaveBeenCalledWith("addon.read", { comp: 4, layer: 9 });
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(execute.mock.calls[0]).toEqual(["addon.update", { comp: 4, layer: 9, extend: true, values }]);
});

it("stays open with the reason when the engine refuses", async () => {
  const user = userEvent.setup();
  const { execute, onClose } = show({ id: "highlight" });
  execute.mockResolvedValue(false);
  await user.click(await screen.findByRole("button", { name: "Einfügen" }));
  expect(await screen.findByText("Kein Platz")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

it("offers to lengthen a video that is too short", async () => {
  plan = { ...PLAN, over: 1.24 };
  const user = userEvent.setup();
  const { execute } = show({ id: "highlight" });
  await user.click(await screen.findByRole("checkbox", { name: "Video um 1,2 s verlängern" }));
  await user.click(screen.getByRole("button", { name: "Einfügen" }));
  expect(execute.mock.calls[0]?.[1]).toMatchObject({ extend: false });
});

it("names what is missing before it offers to lengthen the video", async () => {
  plan = { ...PLAN, over: 1.24 };
  const user = userEvent.setup();
  show({ id: "highlight" });
  await screen.findByRole("checkbox", { name: "Video um 1,2 s verlängern" });
  await user.clear(screen.getByRole("textbox", { name: "Text" }));
  expect(screen.getByText("Es fehlt noch: Text.")).toBeTruthy();
  expect(screen.queryByRole("checkbox", { name: "Video um 1,2 s verlängern" })).toBeNull();
});

it("renders one preview per pause in typing and stops it on closing", async () => {
  const user = userEvent.setup();
  const { unmount } = show({ id: "highlight" });
  await user.type(await screen.findByRole("textbox", { name: "Text" }), "abcdef");
  await waitFor(() => expect(engine.preview.mock.calls.at(-1)?.[0].values.text).toBe("Hallo Weltabcdef"));
  expect(engine.preview.mock.calls.length).toBeLessThan(5);
  expect(engine.stop).not.toHaveBeenCalled();
  unmount();
  expect(engine.stop).toHaveBeenCalledOnce();
});

it("lets the format be chosen for a new video but not inside a video", async () => {
  placed = true;
  const inside = show({ id: "highlight", comp: 4, layer: 9 });
  await screen.findByRole("textbox", { name: "Text" });
  expect(screen.queryByRole("group", { name: "Format" })).toBeNull();
  inside.unmount();
  placed = false;
  start = { format: "9:16" };
  show({ id: "highlight" }, null);
  const format = await screen.findByRole("group", { name: "Format" });
  expect(within(format).getAllByRole("button").map((button) => button.textContent)).toEqual(["9:16", "16:9"]);
  expect(screen.getByRole("button", { name: "Video erstellen" })).toBeTruthy();
});

it("takes typed numbers as they are and brings back wrong ones", async () => {
  const user = userEvent.setup();
  const { execute } = show({ id: "highlight" });
  const speed = await screen.findByRole("spinbutton", { name: "Tempo am Anfang in Wörter/s" });
  await user.clear(speed);
  expect(speed).toHaveProperty("value", "");
  await user.type(speed, "7");
  expect(screen.getByRole("slider", { name: "Tempo am Anfang" })).toHaveProperty("value", "7");
  await user.clear(speed);
  await user.type(speed, "99");
  await user.click(screen.getByRole("button", { name: "Einfügen" }));
  expect(execute.mock.calls[0]?.[1]).toMatchObject({ values: { startSpeed: 12 } });
});

it("adds and removes rows up to the limits", async () => {
  const user = userEvent.setup();
  show({ id: "poll" });
  const list = await screen.findByRole("list", { name: "Antworten" });
  expect(within(list).getByRole("button", { name: "Antwort 1 entfernen" }).hasAttribute("disabled")).toBe(true);
  await user.click(screen.getByRole("button", { name: "Antwort" }));
  expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByRole("button", { name: "Antwort" }).hasAttribute("disabled")).toBe(true);
  await user.click(within(list).getByRole("button", { name: "Antwort 2 entfernen" }));
  expect(within(list).getAllByRole("listitem")).toHaveLength(2);
});

it("shows a preview problem without losing the form", async () => {
  engine.preview.mockRejectedValue("Es fehlt noch: Text.");
  show({ id: "highlight" });
  expect(await screen.findByText("Es fehlt noch: Text.")).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Text" })).toBeTruthy();
  await act(async () => {});
});
