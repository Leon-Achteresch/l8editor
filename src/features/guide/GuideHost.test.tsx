import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domAnimation } from "motion/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Snapshot } from "@/editor/types/editor";
import { EditorVisibilityContext } from "@/editor/lib/editor-visibility-context";
import { GuideHost } from "./GuideHost";
import { openFirstSteps } from "./lib/first-steps";
import { useGuideStore } from "./lib/guide-store";
import { world } from "./test/world";
import type { Guide } from "./types/guide";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), toast: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true }));
vi.mock("@/lib/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.toast }) }));

const GUIDE: Guide = { title: "Titel drehen", layer: "Titel", steps: [
  { text: "Zieh den Abspielkopf auf 2 Sekunden.", anchor: "timeline.ruler", done: { kind: "time", at: 2 } },
  { text: "Klick auf Wiedergeben.", anchor: "preview.play", done: { kind: "play" } },
] };
const PERFORM = "Mach du das";
const execute = vi.fn(async () => true);

function snapshot(changes: Parameters<typeof world>[0] = {}): Snapshot {
  const state = world(changes);
  return { project: { epoch: state.epoch, path: null, dirty: false, time: state.time, selectedLayers: state.selected, items: [{ id: 1, name: "Main", type: "Composition" }] }, layer: state.tree && { properties: state.tree }, viewer: [], comp: state.comp };
}

function host(current: Snapshot | null, playing = false, visible = true, client = new QueryClient()) {
  return <QueryClientProvider client={client}><LazyMotion features={domAnimation}><EditorVisibilityContext value={visible}>
    <button data-guide="timeline.ruler">Zeitlineal</button><button data-guide="preview.play">Play</button>
    <GuideHost snapshot={current} playing={playing} execute={execute} />
  </EditorVisibilityContext></LazyMotion></QueryClientProvider>;
}

beforeEach(() => {
  mocks.invoke.mockResolvedValue(null);
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
});
afterEach(() => {
  document.querySelector(".ai-chat")?.remove();
  Reflect.deleteProperty(document, "elementFromPoint");
  act(() => useGuideStore.setState({ run: null, request: null, world: null, outcomes: {}, askForHelp: null }));
  vi.restoreAllMocks(); mocks.invoke.mockReset(); mocks.toast.mockReset(); execute.mockClear();
});

const begin = (guide = GUIDE) => act(() => useGuideStore.getState().start(guide, "g"));

it("follows the project from the first step to the end", async () => {
  const { rerender } = render(host(snapshot()));
  expect(screen.queryByRole("region")).toBeNull();
  begin();
  expect(await screen.findByRole("region", { name: "Führung: Titel drehen" })).toBeTruthy();
  expect(screen.getByText("Zieh den Abspielkopf auf 2 Sekunden.")).toBeTruthy();
  rerender(host(snapshot({ time: 2 })));
  expect(await screen.findByText("Klick auf Wiedergeben.")).toBeTruthy();
  rerender(host(snapshot({ time: 2 }), true));
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Fertig" }));
  expect(screen.queryByRole("region")).toBeNull();
});

it("lets the app do a single step and reports when that fails", async () => {
  render(host(snapshot()));
  begin();
  const user = userEvent.setup();
  const perform = await screen.findByRole("button", { name: PERFORM });
  await user.click(perform);
  expect(mocks.invoke).toHaveBeenCalledWith("guide_perform", { goal: { kind: "time", at: 2 }, comp: 1, layer: 7 });
  mocks.invoke.mockRejectedValue("Ebene fehlt");
  await user.click(perform);
  await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
  expect(useGuideStore.getState().run).toMatchObject({ index: 0, helping: false });
});

it("pauses the preview before it opens the export for the user", async () => {
  const opened = vi.fn();
  function Editor() {
    const [playing, setPlaying] = useState(true);
    return <QueryClientProvider client={new QueryClient()}><LazyMotion features={domAnimation}><EditorVisibilityContext value>
      <button data-guide="preview.play" onClick={() => setPlaying(false)}>Play</button><button data-guide="header.export" disabled={playing} onClick={opened}>Export</button>
      <GuideHost snapshot={snapshot()} playing={playing} execute={execute} />
    </EditorVisibilityContext></LazyMotion></QueryClientProvider>;
  }
  render(<Editor />);
  begin({ title: "Exportieren", steps: [{ text: "Klick auf „Export“.", anchor: "header.export", done: { kind: "open", anchor: "export.start" } }] });
  await userEvent.setup().click(await screen.findByRole("button", { name: PERFORM }));
  await waitFor(() => expect(opened).toHaveBeenCalledOnce());
  expect(mocks.toast).not.toHaveBeenCalled();
});

it("does not click for a step the user has already left", async () => {
  const opened = vi.fn();
  const editor = (locked: boolean) => <QueryClientProvider client={new QueryClient()}><LazyMotion features={domAnimation}><EditorVisibilityContext value>
    <button data-guide="header.export" disabled={locked} onClick={opened}>Export</button>
    <GuideHost snapshot={snapshot()} playing={false} execute={execute} />
  </EditorVisibilityContext></LazyMotion></QueryClientProvider>;
  const { rerender } = render(editor(true));
  begin({ title: "Exportieren", steps: [{ text: "Klick auf „Export“.", anchor: "header.export", done: { kind: "open", anchor: "export.start" } }] });
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: PERFORM }));
  await user.click(screen.getByRole("button", { name: "Führung beenden" }));
  rerender(editor(false));
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(opened).not.toHaveBeenCalled();
  expect(mocks.toast).not.toHaveBeenCalled();
});

function coverWithChat() {
  const chat = document.body.appendChild(Object.assign(document.createElement("aside"), { className: "ai-chat" }));
  Object.assign(document, { elementFromPoint: () => chat });
}

it("reports a target hidden behind the chat as not visible", async () => {
  coverWithChat();
  render(host(snapshot()));
  begin();
  expect(await screen.findByText(/nicht zu sehen.*schließ den KI-Chat/)).toBeTruthy();
});

it("asks to scroll to a target that only ends up where the chat is docked", async () => {
  coverWithChat();
  render(<div data-testid="scroller" style={{ overflowX: "auto" }}>{host(snapshot())}</div>);
  const scroller = screen.getByTestId("scroller");
  Object.defineProperties(scroller, { scrollWidth: { value: 900 }, clientWidth: { value: 300 } });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this === scroller ? new DOMRect(0, 0, 300, 100) : new DOMRect(0, 0, 900, 20);
  });
  begin();
  expect(await screen.findByText(/Scroll hier nach rechts/)).toBeTruthy();
  expect(screen.queryByText(/schließ den KI-Chat/)).toBeNull();
});

it("moves the keyboard focus between the card and the element", async () => {
  render(host(snapshot()));
  begin();
  await screen.findByRole("region");
  const user = userEvent.setup();
  await user.keyboard("{F6}");
  expect(document.activeElement).toBe(screen.getByRole("region"));
  await user.keyboard("{F6}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Zeitlineal" }));
});

it("ends with a note when another project opens and hides outside the editor", async () => {
  const { rerender } = render(host(snapshot()));
  begin();
  await screen.findByRole("region");
  rerender(host(snapshot(), false, false));
  expect(screen.queryByRole("region")).toBeNull();
  rerender(host(snapshot()));
  expect(await screen.findByRole("region")).toBeTruthy();
  rerender(host(snapshot({ epoch: 9 })));
  await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
  expect(mocks.toast).toHaveBeenCalledWith("Führung beendet, weil ein anderes Projekt offen ist.");
});

it("offers the chat only once the person is stuck", async () => {
  const ask = vi.fn();
  act(() => useGuideStore.getState().offerHelp(ask));
  const { rerender } = render(host(snapshot()));
  begin();
  await screen.findByRole("region");
  expect(screen.queryByRole("button", { name: "KI fragen" })).toBeNull();
  rerender(host(snapshot({ time: 3.5 })));
  expect(await screen.findByText("Der Abspielkopf steht bei 3,5 s. Gebraucht wird 2 s.", {}, { timeout: 3_000 })).toBeTruthy();
  await userEvent.setup().click(screen.getByRole("button", { name: "KI fragen" }));
  expect(ask).toHaveBeenCalledWith("Ich komme bei diesem Schritt nicht weiter: Zieh den Abspielkopf auf 2 Sekunden.");
});

it("builds the sample project for the first steps and stays quiet when that is declined", async () => {
  render(host(snapshot()));
  await act(async () => openFirstSteps());
  await waitFor(() => expect(useGuideStore.getState().run?.id).toBe("first-steps"));
  expect(execute).toHaveBeenNthCalledWith(1, "file.newProject");
  expect(execute).toHaveBeenNthCalledWith(2, "engine.batch", expect.objectContaining({ label: "Beispielprojekt" }));
  act(() => useGuideStore.getState().stop());
  execute.mockResolvedValueOnce(false);
  await act(async () => openFirstSteps());
  expect(useGuideStore.getState().run).toBeNull();
});

it("never offers to change another composition or a deleted layer", async () => {
  const turn: Guide = { ...GUIDE, steps: [{ text: "Schreib 90.", anchor: "property.rotation", done: { kind: "value", property: "rotation", value: [90] } }] };
  const { rerender } = render(host(snapshot()));
  begin(turn);
  expect(await screen.findByRole("button", { name: PERFORM })).toBeTruthy();
  const { comp } = world();
  rerender(host(snapshot({ comp: null, selected: [], tree: null })));
  await waitFor(() => expect(screen.queryByRole("button", { name: PERFORM })).toBeNull());
  rerender(host(snapshot()));
  expect(await screen.findByRole("button", { name: PERFORM })).toBeTruthy();
  rerender(host(snapshot({ comp: comp && { ...comp, layers: comp.layers?.slice(1) }, selected: [], tree: null })));
  await waitFor(() => expect(screen.queryByRole("button", { name: PERFORM })).toBeNull());
});

const EXPORT: Guide = { title: "Speichern", steps: [{ text: "Klick auf Exportieren.", anchor: "export.start", done: { kind: "export" } }] };

function renderQueue(...ids: number[]) {
  return { items: ids.map((id) => ({ id, compName: "Main", status: "Rendering", statusLabel: "Rendering", outputPath: null, renderSettingsSummary: "", outputModuleSummary: "" })), rendering: true };
}

async function waitForExport(before: object, after: object, client?: QueryClient) {
  mocks.invoke.mockResolvedValue(before);
  render(host(snapshot(), false, true, client));
  begin(EXPORT);
  await screen.findByRole("region");
  await waitFor(() => expect(mocks.invoke).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(useGuideStore.getState().run?.status).toBe("running");
  mocks.invoke.mockResolvedValue(after);
  await waitFor(() => expect(useGuideStore.getState().run?.status).toBe("finished"), { timeout: 3_000 });
}

it("counts only an export that starts after the step came up", async () => {
  await waitForExport(renderQueue(1), renderQueue(1, 2));
  expect(await screen.findByText("Dein Video wird jetzt gespeichert.")).toBeTruthy();
});

it("ignores the remembered exports of an earlier project", async () => {
  const client = new QueryClient();
  client.setQueryData(["engine", "render-queue"], renderQueue(1), { updatedAt: Date.now() - 5_000 });
  await waitForExport(renderQueue(), renderQueue(1), client);
});

it("explains a control that stays disabled", async () => {
  render(host(snapshot({ time: 2 })));
  const play = screen.getByRole("button", { name: "Play" });
  begin();
  await screen.findByText("Klick auf Wiedergeben.");
  play.setAttribute("disabled", "");
  expect(await screen.findByText(/„Vorschau wiedergeben“ ist gerade gesperrt/, {}, { timeout: 3_000 })).toBeTruthy();
});
