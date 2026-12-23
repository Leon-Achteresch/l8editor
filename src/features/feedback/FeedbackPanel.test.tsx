import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recordError } from "@/features/errors/lib/error-log";
import { MotionProvider } from "@/providers/motion-provider";
import { FeedbackPanel } from "./FeedbackPanel";
import { useFeedbackStore } from "./lib/feedback-store";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), capture: vi.fn(), replies: {} as Record<string, () => unknown> }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true }));
vi.mock("./lib/capture-app", () => ({ captureApp: mocks.capture }));

const FACTS = { version: "1.5.0", system: "Windows 11", webview: null, userName: "erika", crash: null, projectChecked: true, project: { width: 1080, height: 1920, frameRate: 25, seconds: 10, layers: 3, comps: 1 }, privateWords: ["Hochzeit Meier"] };
const FORM_ID = "form-test";
const URL_SENT = "https://github.com/Leon-Achteresch/l8editor/issues/41";
const calls = (name: string) => mocks.invoke.mock.calls.filter(([command]) => command === name).map(([, args]) => args);
const body = () => new URL(calls("open_issue")[0].url).searchParams.get("body") ?? "";

function Host({ onClose }: { onClose: () => void }) {
  const id = useFeedbackStore((state) => state.formId);
  return id && <FeedbackPanel id={id} onClose={onClose} />;
}

function open() {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<MotionProvider><QueryClientProvider client={client}><Host onClose={onClose} /></QueryClientProvider></MotionProvider>);
  return { user: userEvent.setup(), onClose, view };
}

async function button(name: string) {
  const found = await screen.findByRole("button", { name });
  await waitFor(() => expect(found).toHaveProperty("disabled", false));
  return found;
}

beforeEach(() => {
  localStorage.clear();
  useFeedbackStore.setState({ drafts: [], formId: FORM_ID, request: null, screenshots: {}, sendingId: null });
  mocks.replies = { feedback_facts: () => FACTS, feedback_open_issues: () => [], feedback_cli_ready: () => false, open_issue: () => null, feedback_send: () => ({ url: URL_SENT, foundEarlier: false }), feedback_save: () => true };
  mocks.invoke.mockImplementation(async (command: string) => mocks.replies[command]());
  mocks.capture.mockResolvedValue("iVBORw0KGgo=");
});
afterEach(() => { vi.restoreAllMocks(); mocks.invoke.mockReset(); mocks.capture.mockReset(); });

it("turns a filled form into a cleaned issue and leaves out what is switched off", async () => {
  recordError("cannot read C:\\Users\\erika\\clip.mp4");
  const { user } = open();
  expect(document.activeElement).toBe(screen.getByLabelText("Was ist passiert?"));
  await user.type(screen.getByLabelText("Was ist passiert?"), "Hochzeit Meier lädt nicht. Schade.");
  await user.type(screen.getByLabelText("Schritte, ein Schritt je Zeile"), "Öffnen{Enter}Warten");
  await user.click(await screen.findByRole("checkbox", { name: "Betriebssystem" }));
  await user.click(await button("Auf GitHub öffnen"));
  expect(await screen.findByText(/^Auf GitHub geöffnet/)).toBeTruthy();
  expect(new URL(calls("open_issue")[0].url).searchParams.get("title")).toBe("[Projektinhalt] lädt nicht");
  expect(body()).toContain("1. Öffnen\n2. Warten");
  expect(body()).toContain("- Projektgröße: 1080 × 1920, 25 fps, 3 Ebenen, 10 s");
  expect(body()).toContain("cannot read [Pfad].mp4");
  expect(body()).not.toMatch(/Windows 11|erika|Hochzeit/);
});

it("shows exactly the text that will be sent", async () => {
  const { user } = open();
  await user.type(screen.getByLabelText("Was ist passiert?"), "Zoom springt");
  await user.click(await button("Auf GitHub öffnen"));
  const sent = body();
  await user.click(screen.getByRole("button", { name: "Bearbeiten" }));
  await user.click(screen.getByRole("button", { name: /Vorschau/ }));
  expect(screen.getByLabelText("Text der Meldung").textContent).toBe(sent);
});

it("asks for a description and keeps the draft without a network", async () => {
  const { user } = open();
  await user.click(await button("Auf GitHub öffnen"));
  expect(screen.getByRole("alert").textContent).toBe("Beschreib kurz, was los ist.");
  expect(screen.getByLabelText("Was ist passiert?").getAttribute("aria-invalid")).toBe("true");
  await user.type(screen.getByLabelText("Was ist passiert?"), "Zoom springt");
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  await user.click(await button("Auf GitHub öffnen"));
  expect(screen.getByRole("alert").textContent).toContain("Kein Internet");
  expect(calls("open_issue")).toEqual([]);
  expect(localStorage.getItem("l8editor:feedback")).toContain("Zoom springt");
});

it("sends directly only on an explicit click and only once", async () => {
  mocks.replies.feedback_cli_ready = () => true;
  let finish = (_: unknown) => {};
  mocks.replies.feedback_send = () => new Promise((resolve) => { finish = resolve; });
  const { user } = open();
  await user.type(screen.getByLabelText("Was ist passiert?"), "Zoom springt");
  const send = await button("Direkt senden");
  expect(calls("feedback_send")).toEqual([]);
  await user.dblClick(send);
  await waitFor(() => expect(calls("feedback_send")).toHaveLength(1));
  await act(async () => finish({ url: URL_SENT, foundEarlier: false }));
  expect(await screen.findByText("Gesendet. Danke!")).toBeTruthy();
  expect(calls("feedback_send")).toHaveLength(1);
  expect(calls("feedback_send")[0]).toMatchObject({ kind: "bug", text: { title: "Zoom springt" }, earlier: null });
  expect(calls("feedback_send")[0].id).not.toBe(FORM_ID);
  expect(document.activeElement?.textContent).toBe("Gesendet. Danke!");
  await user.click(screen.getByRole("button", { name: "Ansehen" }));
  expect(calls("open_issue")).toEqual([{ url: URL_SENT }]);
  await user.click(screen.getByRole("button", { name: "Fertig" }));
  expect(useFeedbackStore.getState()).toMatchObject({ drafts: [], formId: null });
});

it("keeps the draft after silence, looks for the earlier version first and forgets it after a refusal", async () => {
  mocks.replies.feedback_cli_ready = () => true;
  mocks.replies.feedback_send = () => ({ url: null, foundEarlier: false });
  const { user } = open();
  await user.type(screen.getByLabelText("Was ist passiert?"), "Zoom springt");
  await user.click(await button("Direkt senden"));
  expect((await screen.findByRole("alert")).textContent).toContain("nicht geantwortet");
  await user.type(screen.getByLabelText("Was ist passiert?"), " immer");
  mocks.replies.feedback_send = () => { throw "GitHub hat die Meldung nicht angenommen."; };
  await user.click(await button("Direkt senden"));
  await waitFor(() => expect(calls("feedback_send")).toHaveLength(2));
  expect(calls("feedback_send")[1].earlier).toEqual(calls("feedback_send")[0].text);
  expect(calls("feedback_send")[1].text.title).toBe("Zoom springt immer");
  expect((await screen.findByRole("alert")).textContent).toContain("nicht angenommen");
  mocks.replies.feedback_send = () => ({ url: URL_SENT, foundEarlier: true });
  await user.click(await button("Direkt senden"));
  expect(await screen.findByText(/frühere Fassung/)).toBeTruthy();
});

it("works without a GitHub account through copy and file", async () => {
  const { user } = open();
  const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  await user.type(screen.getByLabelText("Was ist passiert?"), "Größe springt 🎬");
  await user.click(await button("Text kopieren"));
  expect(copy.mock.calls[0][0]).toMatch(/^# Größe springt 🎬\n\n### Beschreibung/);
  expect(await screen.findByText("Text kopiert.")).toBeTruthy();
  await user.click(screen.getByRole("checkbox", { name: "Bild der App" }));
  expect(await screen.findByRole("button", { name: "Bild groß ansehen" })).toBeTruthy();
  await user.click(await button("Als Datei speichern"));
  expect(await screen.findByText("Als Datei gespeichert.")).toBeTruthy();
  expect(calls("feedback_save")[0].image).toBe("iVBORw0KGgo=");
  await user.click(screen.getByRole("checkbox", { name: "Bild der App" }));
  expect(screen.queryByRole("button", { name: "Bild groß ansehen" })).toBeNull();
});

it("takes over an error, survives a restart and never stores the picture", async () => {
  useFeedbackStore.getState().start({ error: "Preview failed", withoutAi: true });
  const id = useFeedbackStore.getState().formId;
  const { user, view } = open();
  const errors = await screen.findByLabelText("Fehlermeldungen bearbeiten");
  expect(errors).toHaveProperty("value", "Preview failed");
  await user.type(screen.getByLabelText("Was ist passiert?"), "Schwarz");
  await user.click(screen.getByRole("checkbox", { name: "Bild der App" }));
  await screen.findByRole("button", { name: "Bild groß ansehen" });
  view.unmount();
  const saved = localStorage.getItem("l8editor:feedback") ?? "";
  expect(saved).not.toContain("iVBOR");
  useFeedbackStore.setState({ drafts: [], request: null, screenshots: {} });
  localStorage.setItem("l8editor:feedback", saved);
  await useFeedbackStore.persist.rehydrate();
  useFeedbackStore.setState({ formId: null });
  useFeedbackStore.getState().openForm();
  expect(useFeedbackStore.getState().formId).toBe(id);
  open();
  expect(screen.getByLabelText("Was ist passiert?")).toHaveProperty("value", "Schwarz");
  expect(screen.getByLabelText("Fehlermeldungen bearbeiten")).toHaveProperty("value", "Preview failed");
});

it("warns when project names could not be checked and offers no picture then", async () => {
  mocks.replies.feedback_facts = () => ({ ...FACTS, projectChecked: false, project: null, privateWords: [] });
  open();
  expect((await screen.findByRole("alert")).textContent).toContain("Das Projekt antwortet nicht");
  expect(screen.getByRole("checkbox", { name: "Bild der App" })).toHaveProperty("disabled", true);
});

it("links reports that already exist and stays usable when GitHub is silent", async () => {
  mocks.replies.feedback_open_issues = () => [{ number: 7, title: "Timeline: Zoom springt beim Scrollen", url: "https://github.com/Leon-Achteresch/l8editor/issues/7", body: "" }];
  const { user, view } = open();
  await user.type(screen.getByLabelText("Kurztitel"), "Zoom springt in der Timeline");
  await user.click(await screen.findByRole("button", { name: /Zoom springt beim Scrollen/ }));
  expect(calls("open_issue")).toEqual([{ url: "https://github.com/Leon-Achteresch/l8editor/issues/7" }]);
  view.unmount();
  mocks.replies.feedback_open_issues = () => { throw "offline"; };
  open();
  expect(await screen.findByText("Ähnliche Meldungen ließen sich nicht prüfen.")).toBeTruthy();
  expect(await button("Auf GitHub öffnen")).toBeTruthy();
});

it("uses the names of the project that is open when the report leaves", async () => {
  const { user } = open();
  await user.type(screen.getByLabelText("Was ist passiert?"), "Sommerfest und Hochzeit Meier laden nicht");
  await button("Auf GitHub öffnen");
  mocks.replies.feedback_facts = () => ({ ...FACTS, privateWords: ["Sommerfest"] });
  await user.click(await button("Auf GitHub öffnen"));
  await screen.findByText(/^Auf GitHub geöffnet/);
  expect(body()).toContain("[Projektinhalt] und [Projektinhalt] laden nicht");
});

it("keeps deselected parts when the report is opened again and only adds the new error", async () => {
  const { user } = open();
  await user.type(screen.getByLabelText("Was ist passiert?"), "Zoom springt");
  await user.click(await screen.findByRole("checkbox", { name: "Betriebssystem" }));
  act(() => useFeedbackStore.getState().start({ error: null, withoutAi: true }));
  expect(screen.getByRole("checkbox", { name: "Betriebssystem" }).getAttribute("aria-checked")).toBe("false");
  act(() => useFeedbackStore.getState().start({ error: "Preview failed", withoutAi: true }));
  expect(await screen.findByLabelText("Fehlermeldungen bearbeiten")).toHaveProperty("value", "Preview failed");
  expect(screen.getByRole("checkbox", { name: "Betriebssystem" }).getAttribute("aria-checked")).toBe("false");
});

it("leaves error logs out of wishes", async () => {
  recordError("Zoom failed");
  useFeedbackStore.getState().adopt(FORM_ID, { kind: "idea", title: "", area: "Export", description: "Bitte GIF", steps: "", expected: "", actual: "" });
  const { user } = open();
  await user.click(await button("Auf GitHub öffnen"));
  await screen.findByText(/^Auf GitHub geöffnet/);
  expect(screen.queryByText("Fehlermeldungen")).toBeNull();
  expect(body()).not.toContain("Zoom failed");
});
