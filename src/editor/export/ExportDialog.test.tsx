import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, domAnimation } from "motion/react";
import { expect, it, vi } from "vitest";
import { ExportDialog } from "./ExportDialog";
import { ProjectExportDialog } from "./ProjectExportDialog";
import { engineCall } from "../lib/engine";
import { chooseExportFolder } from "./lib/export-destination";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));
vi.mock("./lib/export-destination", () => ({ chooseExportFolder: vi.fn() }));
const comp = {
  id: 1,
  name: "Intro",
  width: 640,
  height: 360,
  duration: 5,
  frameRate: 30,
  layers: [],
};
const project = {
  path: null,
  dirty: false,
  time: 0,
  selectedLayers: [],
  items: [
    { id: 1, name: "Intro", type: "Composition", duration: 5 },
    { id: 2, name: "Outro", type: "Composition", duration: 3 },
  ],
};
function setup(execute = vi.fn().mockResolvedValue(true), engineError?: string) {
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const dialog = (active: typeof comp | null, generation: number, currentProject = project) => (
    <LazyMotion features={domAnimation}>
      <QueryClientProvider client={client}>
        <ProjectExportDialog
          key={generation}
          open
          onOpenChange={vi.fn()}
          project={currentProject}
          comp={active}
          busy={false}
          execute={execute}
          engineError={engineError}
        />
      </QueryClientProvider>
    </LazyMotion>
  );
  const view = render(dialog(comp, 0));
  const showComposition = (active: typeof comp | null, generation = 0) => view.rerender(dialog(active, generation));
  const showItems = (items: typeof project.items) => view.rerender(dialog(comp, 0, { ...project, items }));
  return { execute, user: userEvent.setup(), client, showComposition, showItems };
}

it("updates export choices when the selected composition disappears and another is renamed", async () => {
  const { user, showItems, client, execute } = setup();
  await waitFor(() => expect(client.getQueryData(["engine", "render-queue"])).toBeDefined());
  fireEvent.change(screen.getByRole("textbox", { name: "Export Zielordner" }), { target: { value: "/out" } });
  const start = screen.getByRole("button", { name: "Komposition exportieren" });
  expect(start).toHaveProperty("disabled", false);
  showItems([{ ...project.items[0], type: "Footage" }, { ...project.items[1], name: "Abspann" }]);
  expect(start).toHaveProperty("disabled", true);
  await user.click(screen.getByRole("combobox", { name: "Export Komposition" }));
  expect(screen.getAllByRole("option").map(option => option.textContent)).toEqual(["Abspann"]);
  await user.click(screen.getByRole("option", { name: "Abspann" }));
  await user.click(start);
  expect(execute).toHaveBeenCalledWith("renderQueue.export", expect.objectContaining({ comp: 2 }));
});

it("reuses the last accepted destination across compositions and clears it for a new project", async () => {
  const { user, execute, showComposition, client } = setup();
  await waitFor(() => expect(client.getQueryData(["engine", "render-queue"])).toBeDefined());
  const folder = () => screen.getByRole("textbox", { name: "Export Zielordner" });
  const start = () => screen.getByRole("button", { name: "Komposition exportieren" });
  fireEvent.change(folder(), { target: { value: "/out/Film " } });
  await user.click(start());
  await waitFor(() => expect(execute).toHaveBeenCalledOnce());
  showComposition(null);
  showComposition({ ...comp, id: 2, name: "Outro" });
  expect(folder()).toHaveProperty("value", "/out/Film ");
  expect(screen.getByRole("textbox", { name: "Export Dateiname" })).toHaveProperty("value", "Outro");
  expect(screen.getByText("/out/Film /Outro_h264.mp4")).toBeTruthy();
  fireEvent.change(folder(), { target: { value: "/out/fehlgeschlagen" } });
  execute.mockResolvedValueOnce(false);
  await user.click(start());
  await screen.findByRole("alert");
  showComposition(comp);
  expect(folder()).toHaveProperty("value", "/out/Film ");
  showComposition(comp, 1);
  expect(folder()).toHaveProperty("value", "");
});

it("keeps a newer folder edit when an earlier composition's export start resolves late", async () => {
  let finish: (success: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>(resolve => { finish = resolve; }));
  const { user, showComposition, client } = setup(execute);
  await waitFor(() => expect(client.getQueryData(["engine", "render-queue"])).toBeDefined());
  const folder = () => screen.getByRole("textbox", { name: "Export Zielordner" });
  fireEvent.change(folder(), { target: { value: "/out/Intro" } });
  await user.click(screen.getByRole("button", { name: "Komposition exportieren" }));
  showComposition({ ...comp, id: 2, name: "Outro" });
  fireEvent.change(folder(), { target: { value: "/out/Outro" } });
  await act(async () => { finish(true); });
  expect(folder()).toHaveProperty("value", "/out/Outro");
});

it("chooses a folder and exports multiple formats in one background request", async () => {
  vi.mocked(chooseExportFolder).mockResolvedValue("/tmp/Meine Exporte");
  const { execute, user } = setup();
  await user.click(screen.getByRole("button", { name: "Ordner wählen" }));
  await user.click(screen.getByRole("button", { name: /MOV · ProRes/ }));
  await user.click(
    screen.getByRole("button", { name: "2 Formate exportieren" }),
  );
  await waitFor(() => expect(execute).toHaveBeenCalledOnce());
  expect(execute).toHaveBeenCalledWith(
    "renderQueue.export",
    expect.objectContaining({
      comp: 1,
      settings: expect.objectContaining({
        timeSpan: "comp",
        resolution: "full",
      }),
      outputs: [
        expect.objectContaining({
          format: "h264",
          output: "/tmp/Meine Exporte/Intro_h264.mp4",
        }),
        expect.objectContaining({
          format: "prores",
          output: "/tmp/Meine Exporte/Intro_prores.mov",
        }),
      ],
    }),
  );
});

it("allows choosing a different composition and keeps an export destination after picker cancellation", async () => {
  vi.mocked(chooseExportFolder).mockResolvedValue(null);
  const { execute, user } = setup();
  await user.type(
    screen.getByRole("textbox", { name: "Export Zielordner" }),
    "/tmp/out",
  );
  await user.click(screen.getByRole("button", { name: "Ordner wählen" }));
  expect(
    screen
      .getByRole("textbox", { name: "Export Zielordner" })
      .getAttribute("value"),
  ).toBe("/tmp/out");
  await user.click(
    screen.getByRole("combobox", { name: "Export Komposition" }),
  );
  await user.click(await screen.findByRole("option", { name: "Outro" }));
  await user.click(
    screen.getByRole("button", { name: "Komposition exportieren" }),
  );
  await waitFor(() =>
    expect(execute).toHaveBeenCalledWith(
      "renderQueue.export",
      expect.objectContaining({ comp: 2 }),
    ),
  );
});

it("prevents empty format selection and reports a failed start", async () => {
  const { execute, user } = setup(vi.fn().mockResolvedValue(false));
  await user.type(
    screen.getByRole("textbox", { name: "Export Zielordner" }),
    "/tmp/out",
  );
  await user.click(screen.getByRole("button", { name: /MP4 · H.264/ }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Bitte mindestens ein Format",
  );
  await user.click(screen.getByRole("button", { name: /MP4 · H.264/ }));
  await user.click(
    screen.getByRole("button", { name: "Komposition exportieren" }),
  );
  await screen.findByText(/Export konnte nicht gestartet werden/);
  expect(execute).toHaveBeenCalledOnce();
});

it("checks the generated Windows output name and accepts the corrected export", async () => {
  const { execute, user } = setup();
  const folder = screen.getByRole("textbox", { name: "Export Zielordner" });
  const filename = screen.getByRole("textbox", { name: "Export Dateiname" });
  const start = screen.getByRole("button", { name: "Komposition exportieren" });
  fireEvent.change(filename, { target: { value: "NUL.Entwurf" } });
  fireEvent.change(folder, { target: { value: "D:/Ausgabe" } });
  expect((await screen.findByRole("alert")).textContent).toContain("Gerätename");
  expect(start).toHaveProperty("disabled", true);
  const form = start.closest("form");
  if (!form) throw new Error("Exportformular fehlt.");
  fireEvent.submit(form);
  expect(execute).not.toHaveBeenCalled();
  fireEvent.change(folder, { target: { value: "/Ausgabe" } });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.change(folder, { target: { value: "D:/Ausgabe" } });
  fireEvent.change(filename, { target: { value: "NUL" } });
  await user.click(start);
  expect(execute).toHaveBeenCalledWith("renderQueue.export", expect.objectContaining({
    outputs: [expect.objectContaining({ output: "D:/Ausgabe/NUL_h264.mp4" })],
  }));
});

it("shows live progress, prevents concurrent starts and stops the job", async () => {
  const { execute, user, client } = setup();
  await waitFor(() =>
    expect(client.getQueryData(["engine", "render-queue"])).toBeDefined(),
  );
  const rendering = { items: [], rendering: true, progress: { done: 3, total: 12, elapsed: 1, remaining: 3 } };
  vi.mocked(engineCall).mockResolvedValue(rendering);
  client.setQueryData(["engine", "render-queue"], rendering);
  const progress = await screen.findByRole("region", { name: "Exportstatus" });
  expect(within(progress).getByRole("status").textContent).toContain("25 %");
  await user.click(screen.getByRole("button", { name: "Stoppen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("renderQueue.stop"));
});

it("keeps selected formats visible and removable after collapsing the format list", async () => {
  const { user, execute } = setup();
  expect(screen.queryByRole("button", { name: /MP4 · HEVC/ })).toBeNull();
  await user.click(
    screen.getByRole("button", { name: "Alle 14 Formate anzeigen" }),
  );
  expect(
    screen
      .getByRole("button", { name: /MP4 · H.264/ })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  await user.click(screen.getByRole("button", { name: /MP4 · HEVC/ }));
  await user.click(screen.getByRole("button", { name: /EXR-Sequenz/ }));
  await user.click(screen.getByRole("button", { name: "Weniger Formate" }));
  const hevc = screen.getByRole("button", { name: /MP4 · HEVC/, pressed: true });
  expect(screen.getByRole("button", { name: /EXR-Sequenz/, pressed: true })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /MP4 · AV1/ })).toBeNull();
  hevc.focus();
  await user.keyboard("{Enter}");
  expect(screen.queryByRole("button", { name: /MP4 · HEVC/ })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Alle 14 Formate anzeigen" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Export Zielordner" }), { target: { value: "/out" } });
  await user.click(screen.getByRole("button", { name: "2 Formate exportieren" }));
  expect(execute).toHaveBeenCalledWith("renderQueue.export", expect.objectContaining({
    outputs: [expect.objectContaining({ format: "h264" }), expect.objectContaining({ format: "exr" })],
  }));
});

it("keeps the active job and its stop action available while an unfinished draft is locked", async () => {
  const { user, client, execute } = setup();
  await waitFor(() => expect(client.getQueryData(["engine", "render-queue"])).toBeDefined());
  await user.click(screen.getByRole("button", { name: /MP4 · H.264/ }));
  expect(await screen.findByText("Bitte mindestens ein Format auswählen.")).toBeTruthy();
  const rendering = { items: [], rendering: true, progress: { done: 1, total: 4, elapsed: 1, remaining: 3 } };
  vi.mocked(engineCall).mockResolvedValue(rendering);
  execute.mockImplementationOnce(async () => {
    vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
    return true;
  });
  await act(async () => { await client.refetchQueries({ queryKey: ["engine", "render-queue"] }); });
  const status = await screen.findByRole("region", { name: "Exportstatus" });
  expect(within(status).getByRole("progressbar").getAttribute("value")).toBe("0.25");
  expect(screen.queryByText("Bitte mindestens ein Format auswählen.")).toBeNull();
  await user.click(within(status).getByRole("button", { name: "Stoppen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.stop");
  expect(await screen.findByText("Bitte mindestens ein Format auswählen.")).toBeTruthy();
});

it("keeps form submission disabled after a status check fails and enables it after a successful retry", async () => {
  const { user, client, execute } = setup();
  const queryKey = ["engine", "render-queue"];
  await waitFor(() => expect(client.getQueryData(queryKey)).toBeDefined());
  fireEvent.change(screen.getByRole("textbox", { name: "Export Zielordner" }), { target: { value: "/out" } });
  vi.mocked(engineCall).mockRejectedValueOnce(new Error("Offline"));
  await act(async () => { await client.invalidateQueries({ queryKey }); });
  const retry = await screen.findByRole("button", { name: "Erneut laden" });
  const start = screen.getByRole("button", { name: "Komposition exportieren" });
  expect(start).toHaveProperty("disabled", true);
  const form = start.closest("form");
  if (!form) throw new Error("Exportformular fehlt.");
  fireEvent.submit(form);
  expect(execute).not.toHaveBeenCalled();
  await user.click(retry);
  await waitFor(() => expect(start).toHaveProperty("disabled", false));
  await user.click(start);
  expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.export", expect.objectContaining({ comp: 1 }));
});

it("does not load or poll the render queue while the export dialog is closed", () => {
  vi.mocked(engineCall).mockClear();
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><ExportDialog open={false} onOpenChange={vi.fn()} project={project} comp={comp} busy={false} execute={vi.fn()} /></QueryClientProvider>);
  expect(engineCall).not.toHaveBeenCalled();
  client.clear();
});

it("preserves rapid advanced-option changes in the same interaction batch", async () => {
  const { user } = setup();
  await user.click(screen.getByRole("button", { name: "Erweiterte Optionen" }));
  const rate = screen.getByRole("spinbutton", { name: "Export Bildrate" });
  const bitrate = screen.getByRole("spinbutton", { name: "Video-Bitrate" });
  act(() => {
    fireEvent.change(rate, { target: { value: "24" } });
    fireEvent.change(bitrate, { target: { value: "8000" } });
  });
  expect(rate).toHaveProperty("value", "24");
  expect(bitrate).toHaveProperty("value", "8000");
});

it("summarizes the actual range, resolution and frame rate beside the export action", async () => {
  const { user, execute } = setup();
  expect(screen.getByText("Gesamte Komposition · Originalauflösung")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Erweiterte Optionen" }));
  await user.click(screen.getByRole("combobox", { name: "Zeitbereich" }));
  await user.click(await screen.findByRole("option", { name: "Arbeitsbereich" }));
  await user.click(screen.getByRole("combobox", { name: "Auflösung" }));
  await user.click(await screen.findByRole("option", { name: /halbe Auflösung/ }));
  expect(screen.getByText("Arbeitsbereich · Halbe Auflösung")).toBeTruthy();
  await user.click(screen.getByRole("combobox", { name: "Zeitbereich" }));
  await user.click(await screen.findByRole("option", { name: "Eigener Bereich" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Export Start" }), { target: { value: "0.25" } });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Export Ende" }), { target: { value: "2.75" } });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Export Bildrate" }), { target: { value: "29.97" } });
  await user.click(screen.getByRole("button", { name: "Erweiterte Optionen" }));
  expect(screen.getByText("0,25–2,75 s · Halbe Auflösung · 29,97 fps")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "Export Zielordner" }), { target: { value: "/out" } });
  await user.click(screen.getByRole("button", { name: "Komposition exportieren" }));
  expect(execute).toHaveBeenCalledWith("renderQueue.export", expect.objectContaining({
    settings: expect.objectContaining({ timeSpan: "custom", start: 0.25, end: 2.75, resolution: "half", frameRate: 29.97 }),
  }));
});

it("keeps a readable export failure beside the submit action with optional technical details", async () => {
  const error = "clip.mp4 is footage, and a render never replaces footage; choose another Output To";
  const { user, client } = setup(vi.fn().mockResolvedValue(false), error);
  await waitFor(() => expect(client.getQueryData(["engine", "render-queue"])).toBeDefined());
  const previous = { items: [{ id: 1, compName: "Intro", status: "Done", statusLabel: "Done", outputPath: "/old.mp4", renderSettingsSummary: "", outputModuleSummary: "", extraOutputs: [] }], rendering: false };
  vi.mocked(engineCall).mockResolvedValue(previous);
  await act(async () => { await client.invalidateQueries({ queryKey: ["engine", "render-queue"] }); });
  expect(await screen.findByText("Intro: Export abgeschlossen")).toBeTruthy();
  await user.type(screen.getByRole("textbox", { name: "Export Zielordner" }), "/out");
  await user.click(screen.getByRole("button", { name: "Komposition exportieren" }));
  const alert = await screen.findByRole("alert");
  expect(alert.closest('[data-slot="dialog-footer"]')).not.toBeNull();
  expect(alert.textContent).toContain("Die Ausgabe würde eine Projektquelle überschreiben.");
  expect(screen.queryByText("Intro: Export abgeschlossen")).toBeNull();
  expect(screen.queryByText(error)).toBeNull();
  await user.click(within(alert).getByRole("button", { name: "Details" }));
  expect(within(alert).getByRole("region", { name: "Details" }).textContent).toBe(error);
});
