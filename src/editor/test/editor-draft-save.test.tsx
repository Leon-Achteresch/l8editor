import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { message } from "@tauri-apps/plugin-dialog";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import { engineCall } from "../lib/engine";
import { dispatchDesktopCommand } from "@/features/desktop/lib/editor-commands";
import { useEditorShortcuts } from "../shortcuts/hooks/use-editor-shortcuts";
import { TimelinePropertyRow } from "../timeline/TimelinePropertyRow";
import { CompositionSettingsForm } from "../composition/CompositionSettingsForm";
import { TimelineClipSettings } from "../timeline/TimelineClipSettings";
import { CanvasTextEditor } from "../viewer/CanvasTextEditor";
import { PropertyField } from "../inspector/PropertyField";
import { useEditor } from "../hooks/use-editor";
import { updateEditor } from "../lib/editor-update";
import type { Snapshot } from "../types/editor";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn().mockResolvedValue("Verwerfen"), save: vi.fn(), open: vi.fn() }));
vi.mock("../lib/editor-update", () => ({ updateEditor: vi.fn() }));
vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), engineCall: vi.fn() }));

let surface = "inspector";
let width = 64;
let clipStart = 0;
let text = "Before";
let savedWidth = 64;
let savedClipStart = 0;
let savedText = "Before";
let opacity = 100;
let savedOpacity = 100;
let rejectWrite = false;
let releaseWrite: (() => void) | null = null;
let pendingWrite: Promise<void> | null = null;
let path = "/first.ecproj";
let dirty = false;

function snapshot(): Snapshot {
  return { project: { path, dirty, time: 0, selectedLayers: [2], items: [] },
    comp: { id: 1, name: "Main", width, height: 36, frameRate: 30, duration: 5, layers: [{ id: 2, name: "Title", type: "Text", in: clipStart, out: 5, start: 0, stretch: 100 }] },
    viewer: [], layer: { properties: { path: "", uid: 0, name: "Root", children: [{ path: "transform/opacity", uid: 3, name: "Opacity", type: "scalar", value: opacity, keys: [] }] } } };
}

function DraftEditor() {
  const editor = useEditor();
  useEditorShortcuts({ snapshot: editor.snapshot, commands: [{ id: "file.save", label: "Save", enabled: true, params: "{}", why: null }],
    bindings: [{ key: "save", command: "file.save", label: "Save", scope: "Application", keys: ["Cmd+S"] }],
    busy: editor.busy, execute: editor.execute, onPlayback: () => {}, onRequest: () => {}, onReveal: () => {} });
  const comp = editor.snapshot?.comp;
  const property = editor.snapshot?.layer?.properties.children[0];
  if (!comp || !property || !("type" in property)) return null;
  const context = { comp: comp.id, layer: 2, time: 0, frameRate: comp.frameRate, duration: comp.duration, start: 0, stretch: 100, busy: editor.busy, execute: editor.execute };
  return <div className="editor"><output aria-label="Speicherstatus">{editor.snapshot?.project.dirty ? "Ungespeichert" : "Gespeichert"}</output>{surface === "both" ? <><CompositionSettingsForm comp={comp} busy={editor.busy} execute={editor.execute} /><PropertyField property={property} context={context} /></> : surface === "timeline" ? <TimelinePropertyRow property={property} context={context} depth={0} />
    : surface === "composition" ? <CompositionSettingsForm comp={comp} busy={editor.busy} execute={editor.execute} />
    : surface === "clip" ? <TimelineClipSettings clip={comp.layers[0]} tracks={[{ id: "v1", name: "Video", kind: "video", layers: [2] }]} duration={comp.duration} frameRate={comp.frameRate} busy={editor.busy}
      onChange={async (_track, start) => editor.execute("layer.setTiming", { layer: 2, in: start })} />
    : surface === "canvas" ? <CanvasTextEditor edit={{ layer: 2, text, position: [0, 0] }} busy={editor.busy} onPreview={() => {}} onCancel={() => {}}
      onSave={async (value) => editor.execute("layer.setText", { layer: 2, text: value })} />
    : <PropertyField key={editor.projectGeneration} property={property} context={context} />}</div>;
}

beforeEach(() => {
  vi.mocked(message).mockResolvedValue("Verwerfen");
  vi.mocked(engineCall).mockImplementation(async (command) => {
    if (command === "project.summary") return { path, dirty };
    if (command === "file.save") { savedOpacity = opacity; savedWidth = width; savedClipStart = clipStart; savedText = text; dirty = false; return {}; }
    throw new Error(`Unexpected engine command: ${command}`);
  });
  surface = "inspector"; width = 64; savedWidth = 64; clipStart = 0; savedClipStart = 0; text = "Before"; savedText = "Before";
  opacity = 100; savedOpacity = 100; rejectWrite = false; pendingWrite = null; releaseWrite = null; path = "/first.ecproj"; dirty = false;
  vi.mocked(updateEditor).mockImplementation(async (args) => {
    const params = args.params;
    const value = params && typeof params === "object" && "value" in params ? params.value : undefined;
    let error: string | undefined;
    if (args.command === "prop.set") {
      await pendingWrite;
      if (rejectWrite) error = "QA write rejected";
      else if (typeof value === "number") { opacity = value; dirty = true; }
    }
    if (args.command === "comp.settings" && params && typeof params === "object" && "width" in params && typeof params.width === "number") width = params.width;
    if (args.command === "layer.setTiming" && params && typeof params === "object" && "in" in params && typeof params.in === "number") clipStart = params.in;
    if (args.command === "layer.setText" && params && typeof params === "object" && "text" in params && typeof params.text === "string") text = params.text;
    if (["comp.settings", "layer.setTiming", "layer.setText"].includes(String(args.command))) dirty = true;
    if (["file.save", "file.saveAs"].includes(String(args.command))) { savedOpacity = opacity; savedWidth = width; savedClipStart = clipStart; savedText = text; dirty = false; }
    return { state: { snapshot: snapshot(), commands: [], ...(error ? { error } : {}) } };
  });
});

async function setup() {
  render(<DraftEditor />);
  const field = await screen.findByRole("spinbutton", { name: "Opacity" });
  vi.mocked(updateEditor).mockClear();
  return { field, user: userEvent.setup() };
}

it.each(["file.save", "file.saveAs"])("commits a focused property before native %s and retains focus", async (command) => {
  const { field, user } = await setup();
  await user.clear(field); await user.type(field, "42");
  expect(opacity).toBe(100);
  act(() => { dispatchDesktopCommand(command, { path: "/saved.ecproj" }); });
  await waitFor(() => expect(savedOpacity).toBe(42));
  expect(vi.mocked(updateEditor).mock.calls.map(([args]) => args.command)).toEqual(["prop.set", command]);
  expect(document.activeElement).toBe(field);
});

it.each(["file.save", "file.saveAs", "file.open", "file.import"])("blocks %s on an invalid focused draft and keeps its correction available", async (command) => {
  const { field, user } = await setup();
  await user.clear(field);
  act(() => { dispatchDesktopCommand(command); });
  expect((await screen.findByRole("alert")).textContent).toContain("Ungültiger Wert");
  expect(updateEditor).not.toHaveBeenCalled();
  await user.type(field, "56");
  act(() => { dispatchDesktopCommand("file.save"); });
  await waitFor(() => expect(savedOpacity).toBe(56));
});

it("does not write a project when committing its active draft was rejected", async () => {
  rejectWrite = true;
  const { field, user } = await setup();
  await user.clear(field); await user.type(field, "42");
  act(() => { dispatchDesktopCommand("file.save"); });
  expect((await screen.findByRole("alert")).textContent).toContain("Wert konnte nicht übernommen");
  expect(vi.mocked(updateEditor).mock.calls.map(([args]) => args.command)).toEqual(["prop.set"]);
  expect(field).toHaveProperty("value", "42");
});

it("waits for an already submitted property before saving and does not submit it twice", async () => {
  const { field, user } = await setup();
  await user.clear(field); await user.type(field, "42");
  pendingWrite = new Promise<void>((resolve) => { releaseWrite = resolve; });
  fireEvent.submit(field.closest("form") ?? field);
  await waitFor(() => expect(updateEditor).toHaveBeenCalledTimes(1));
  act(() => { dispatchDesktopCommand("file.save"); });
  expect(savedOpacity).toBe(100);
  await act(async () => { releaseWrite?.(); });
  await waitFor(() => expect(savedOpacity).toBe(42));
  expect(vi.mocked(updateEditor).mock.calls.map(([args]) => args.command)).toEqual(["prop.set", "file.save"]);
});


it.each([
  ["inspector", "Opacity", "42", "prop.set"],
  ["timeline", "Opacity", "42", "prop.set"],
  ["composition", "Kompositionsbreite", "128", "comp.settings"],
  ["clip", "Clip-Anfang", "1", "layer.setTiming"],
  ["canvas", "Text in der Vorschau", "Neu 🌿", "layer.setText"],
])("Cmd+S commits the focused %s draft into the project", async (kind, name, value, command) => {
  surface = kind;
  render(<DraftEditor />);
  const field = await screen.findByLabelText(name);
  const user = userEvent.setup();
  await user.clear(field); await user.type(field, value);
  vi.mocked(updateEditor).mockClear();
  fireEvent.keyDown(field, { key: "s", ctrlKey: true });
  fireEvent.keyUp(field, { key: "s", ctrlKey: true });
  await waitFor(() => expect(vi.mocked(updateEditor).mock.calls.map(([args]) => args.command)).toEqual([command, "file.save"]));
  expect(savedOpacity).toBe(kind === "inspector" || kind === "timeline" ? 42 : 100);
  expect(savedWidth).toBe(kind === "composition" ? 128 : 64);
  expect(savedClipStart).toBe(kind === "clip" ? 1 : 0);
  expect(savedText).toBe(kind === "canvas" ? "Neu 🌿" : "Before");
});

it.each([
  ["timeline", "Opacity"], ["composition", "Kompositionsbreite"],
  ["clip", "Clip-Anfang"], ["canvas", "Text in der Vorschau"],
])("rejects an empty focused %s draft before native Save", async (kind, name) => {
  surface = kind;
  render(<DraftEditor />);
  const field = await screen.findByLabelText(name);
  await userEvent.setup().clear(field);
  vi.mocked(updateEditor).mockClear();
  act(() => { dispatchDesktopCommand("file.save"); });
  await screen.findByRole("alert");
  expect(updateEditor).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(field);
});


it.each([
  ["inspector", "Opacity", "42"], ["timeline", "Opacity", "42"],
  ["composition", "Kompositionsbreite", "128"], ["clip", "Clip-Anfang", "1"],
  ["canvas", "Text in der Vorschau", "Schließen 🌿"],
])("protects the focused %s draft before quitting or installing an update", async (kind, name, value) => {
  surface = kind; render(<DraftEditor />);
  const field = await screen.findByLabelText(name);
  const user = userEvent.setup(); await user.clear(field); await user.type(field, value);
  vi.mocked(message).mockResolvedValue("Speichern");
  let allowed = false;
  await act(async () => { allowed = await protectUnsavedProject("Update installieren"); });
  expect(allowed).toBe(true);
  expect(message).toHaveBeenCalledOnce();
  expect(savedOpacity).toBe(kind === "inspector" || kind === "timeline" ? 42 : 100);
  expect(savedWidth).toBe(kind === "composition" ? 128 : 64);
  expect(savedClipStart).toBe(kind === "clip" ? 1 : 0);
  expect(savedText).toBe(kind === "canvas" ? "Schließen 🌿" : "Before");
  expect(screen.getByLabelText("Speicherstatus").textContent).toBe("Gespeichert");
});

it("blocks quitting on an invalid draft before prompting or saving", async () => {
  const { field, user } = await setup(); await user.clear(field);
  let allowed = true;
  await act(async () => { allowed = await protectUnsavedProject("Beenden", true); });
  expect(allowed).toBe(false); expect(message).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("Ungültiger Wert");
});

it("waits for already running edits before deciding a project is clean enough to leave", async () => {
  const { field, user } = await setup(); await user.clear(field); await user.type(field, "42");
  pendingWrite = new Promise<void>((resolve) => { releaseWrite = resolve; });
  fireEvent.submit(field.closest("form") ?? field);
  await waitFor(() => expect(updateEditor).toHaveBeenCalledTimes(1));
  vi.mocked(message).mockResolvedValue("Speichern");
  let leaving: Promise<boolean> | undefined;
  act(() => { leaving = protectUnsavedProject("Beenden", true); });
  expect(message).not.toHaveBeenCalled();
  await act(async () => { releaseWrite?.(); expect(await leaving).toBe(true); });
  expect(message).toHaveBeenCalledOnce(); expect(savedOpacity).toBe(42);
});


it("saves all outstanding visible drafts when focus moved from composition settings to a property", async () => {
  surface = "both"; render(<DraftEditor />);
  const widthField = await screen.findByLabelText("Kompositionsbreite");
  const field = screen.getByLabelText("Opacity"); const user = userEvent.setup();
  await user.clear(widthField); await user.type(widthField, "128");
  await user.clear(field); await user.type(field, "42");
  act(() => { dispatchDesktopCommand("file.save"); });
  await waitFor(() => expect(savedOpacity).toBe(42));
  expect(savedWidth).toBe(128);
});

it("blocks Save when another visible form still contains an invalid draft", async () => {
  surface = "both"; render(<DraftEditor />);
  const widthField = await screen.findByLabelText("Kompositionsbreite");
  const field = screen.getByLabelText("Opacity"); const user = userEvent.setup();
  await user.clear(widthField); await user.clear(field); await user.type(field, "42");
  vi.mocked(updateEditor).mockClear();
  act(() => { dispatchDesktopCommand("file.save"); });
  await screen.findByRole("alert");
  expect(vi.mocked(updateEditor).mock.calls.some(([args]) => args.command === "file.save")).toBe(false);
});
