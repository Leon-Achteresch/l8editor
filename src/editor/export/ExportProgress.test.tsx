import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { ExportProgress } from "./ExportProgress";
import { renderQueueSchema } from "../timeline/lib/render-queue";

const invoke = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@tauri-apps/api/core", async (original) => ({ ...await original<typeof import("@tauri-apps/api/core")>(), invoke }));

it("displays the current queue item and its estimate, then resets when the next item begins", () => {
  const client = new QueryClient();
  const items = ["Entwurf", "Interview", "Abspann"].map((compName, index) => ({
    id: index + 10, compName, statusLabel: "Rendering", renderSettingsSummary: "", outputModuleSummary: "", outputPath: null,
  }));
  const state = { current: 11, items_done: 1, items_total: 3, done: 24, total: 96, elapsed: 26, remaining: 65.2 };
  const view = (progress: Partial<typeof state>) => <QueryClientProvider client={client}>
    <ExportProgress queue={renderQueueSchema.parse({ rendering: true, items, progress: { ...state, ...progress } })} execute={vi.fn()} />
  </QueryClientProvider>;
  const { rerender } = render(view({}));
  expect(screen.getByRole("status").textContent).toBe("Auftrag 2 von 3 · Interview · 25 %");
  expect(screen.getByText(/24 \/ 96 Ausgabeframes · noch ca. 1 min 6 s/)).toBeTruthy();
  expect(screen.getByRole("progressbar").getAttribute("value")).toBe("0.25");
  rerender(view({ current: 12, items_done: 2, done: 0, total: 0, remaining: 0 }));
  expect(screen.getByRole("status").textContent).toBe("Auftrag 3 von 3 · Abspann");
  expect(screen.getByRole("progressbar").hasAttribute("value")).toBe(false);
  expect(screen.queryByText(/Ausgabeframes|noch ca\./)).toBeNull();
});

it("reports a rejected stop request and allows retrying it", async () => {
  const execute = vi.fn().mockRejectedValueOnce(new Error("Exportprozess nicht erreichbar")).mockResolvedValue(true);
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><ExportProgress queue={{ items: [], rendering: true }} execute={execute} /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Stoppen" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Exportprozess nicht erreichbar");
  await user.click(screen.getByRole("button", { name: "Stoppen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("reports every queue state when a failed export precedes a completed or paused job", async () => {
  const client = new QueryClient();
  const user = userEvent.setup();
  const view = (statuses: (string | { Failed: string })[]) => {
    const items = statuses.map((status, i) => ({
      id: i + 10, compName: ["Intro", "Titel", "Abspann", "Vorschau"][i], status,
      statusLabel: typeof status === "string" ? status : "Failed",
      renderSettingsSummary: "", outputModuleSummary: "", outputPath: `/out/${i + 1}.mp4`,
    }));
    return <QueryClientProvider client={client}>
      <ExportProgress queue={renderQueueSchema.parse({ rendering: false, items })} execute={vi.fn()} />
    </QueryClientProvider>;
  };
  const { rerender } = render(view([{ Failed: "Ziel gesperrt" }, "Done", "Done", "Unqueued"]));
  const alert = screen.getByRole("alert");
  expect(screen.getByText(/1 fehlgeschlagen · 2 abgeschlossen · 1 pausiert/)).toBe(alert);
  expect(alert.textContent).toContain("Intro · /out/1.mp4 · Ziel gesperrt");
  rerender(view([{ Failed: "Ziel gesperrt" }, { Failed: "Quelle fehlt" }, "Done"]));
  expect(screen.getByText(/2 fehlgeschlagen/)).toBe(screen.getByRole("alert"));
  expect(screen.queryByText("Titel · /out/2.mp4 · Quelle fehlt")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Fehlerdetails" }));
  expect(screen.getByText("Intro · /out/1.mp4 · Ziel gesperrt")).toBeTruthy();
  expect(screen.getByText("Titel · /out/2.mp4 · Quelle fehlt")).toBeTruthy();
  rerender(view(["Done", "Done", "Queued"]));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Renderliste · 2 abgeschlossen · 1 wartend")).toBe(screen.getByRole("status"));
  expect(screen.queryByRole("button", { name: "Fehlerdetails" })).toBeNull();
});

it("tells where the new file is when the earlier one could not be replaced, and explains a full disk", () => {
  const item = { id: 1, compName: "Intro", statusLabel: "Done", renderSettingsSummary: "", outputModuleSummary: "", outputPath: "C:\\Videos\\Intro.mp4" };
  const kept = { ...item, status: "Done", keptOutputs: [{ wanted: "C:\\Videos\\Intro.mp4", path: "C:\\Videos\\Intro_1.mp4" }] };
  const full = { ...item, status: { Failed: "i/o: There is not enough space on the disk. (os error 112)" } };
  const view = (entry: object) => <QueryClientProvider client={new QueryClient()}>
    <ExportProgress queue={renderQueueSchema.parse({ rendering: false, items: [entry] })} execute={vi.fn()} />
  </QueryClientProvider>;
  const { rerender } = render(view(kept));
  expect(screen.getByText(/„Intro\.mp4“ wurde nicht ersetzt.*„Intro_1\.mp4“/)).toBeTruthy();
  rerender(view(full));
  expect(screen.getByRole("alert").textContent).toContain("Der Datenträger ist voll. Schaffe Platz und exportiere erneut. (os error 112)");
});

it("offers to view the finished file under the name it really got", async () => {
  const user = userEvent.setup();
  const item = { id: 1, compName: "Film", status: "Done", statusLabel: "Done", renderSettingsSummary: "", outputModuleSummary: "", outputPath: "C:/v/Film.mp4", keptOutputs: [{ wanted: "C:/v/Film.mp4", path: "C:/v/Film 2.mp4" }] };
  const view = (items: object[]) => <QueryClientProvider client={new QueryClient()}><ExportProgress queue={renderQueueSchema.parse({ rendering: false, items })} execute={vi.fn()} /></QueryClientProvider>;
  const old = [{ ...item, id: 7, outputPath: "C:/alt/Alt.mp4", keptOutputs: [] }, { ...item, id: 8, status: "UserStopped" }];
  const { rerender } = render(view([...old, { ...item, id: 9 }]));
  expect(screen.queryByRole("button", { name: "Ordner öffnen" })).toBeNull();
  act(() => useExportActivityStore.getState().start(8));
  await user.click(screen.getByRole("button", { name: "Ansehen" }));
  await user.click(screen.getByRole("button", { name: "Ordner öffnen" }));
  expect(invoke.mock.calls).toEqual([["open_export", { path: "C:/v/Film 2.mp4", folder: false }], ["open_export", { path: "C:/v/Film 2.mp4", folder: true }]]);
  rerender(view([...old, { ...item, id: 9, outputPath: "C:/v/Bild_[#####].png", keptOutputs: [] }]));
  expect(screen.queryByRole("button", { name: "Ansehen" })).toBeNull();
  rerender(view([...old, { ...item, id: 9, status: { Failed: "disk full" } }]));
  expect(screen.queryByRole("button", { name: "Ordner öffnen" })).toBeNull();
});
