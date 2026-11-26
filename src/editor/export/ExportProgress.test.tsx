import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ExportProgress } from "./ExportProgress";
import { renderQueueSchema } from "../timeline/lib/render-queue";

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
