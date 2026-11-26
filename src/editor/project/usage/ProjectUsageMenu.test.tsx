import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { indexProjectItems } from "../lib/project-items";
import { ProjectUsageMenu } from "./ProjectUsageMenu";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
const index = indexProjectItems([
  { id: 1, name: "Medien", type: "Folder" }, { id: 2, name: "Logo", type: "Footage" },
  { id: 3, name: "Titel", type: "Composition", parent: 1 }, { id: 4, name: "Titel", type: "Composition" },
]);
const used = { item: 2, count: 3, comps: [{ id: 3, name: "Titel", layers: 1 }, { id: 4, name: "Titel", layers: 2 }] };

function setup() {
  const client = new QueryClient();
  const execute = vi.fn().mockResolvedValue(true);
  const view = (revision: number, busy = false) => <QueryClientProvider client={client}>
    <ProjectUsageMenu itemId={2} index={index} generation={1} revision={revision} busy={busy} execute={execute} />
  </QueryClientProvider>;
  const { rerender } = render(view(0));
  return { user: userEvent.setup(), execute, update: (revision: number, busy = false) => rerender(view(revision, busy)) };
}

it("reads on demand, distinguishes duplicate compositions and opens the chosen ID", async () => {
  const call = vi.mocked(engineCall).mockReset().mockResolvedValue(used);
  const { user, execute } = setup();
  expect(call).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Verwendet in …" }));
  expect(call).toHaveBeenCalledExactlyOnceWith("project.usedIn", { item: 2 });
  expect(await screen.findByRole("menuitem", { name: /Titel.*Medien.*1 Ebene/ })).toBeTruthy();
  await user.click(screen.getByRole("menuitem", { name: /Titel.*Projektwurzel.*2 Ebenen/ }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.open", { comp: 4 });
  expect(screen.queryByRole("menu")).toBeNull();
});

it("retries invalid results and explains an empty result", async () => {
  const call = vi.mocked(engineCall).mockReset().mockResolvedValueOnce({ ...used, item: 5 })
    .mockResolvedValueOnce({ ...used, count: 1 }).mockResolvedValueOnce({ item: 2, comps: [], count: 0 });
  const { user } = setup();
  await user.click(screen.getByRole("button", { name: "Verwendet in …" }));
  expect((await screen.findByRole("alert")).textContent).toContain("zugeordnet");
  await user.click(screen.getByRole("menuitem", { name: "Erneut versuchen" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("unvollständig"));
  await user.click(screen.getByRole("menuitem", { name: "Erneut versuchen" }));
  expect(await screen.findByText("Keine direkten Ebenenverwendungen.")).toBeTruthy();
  expect(call).toHaveBeenCalledTimes(3);
});

it("keeps a late result out of a newer revision and disables opening while busy", async () => {
  let finish = (_value: unknown) => {};
  vi.mocked(engineCall).mockReset().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ item: 2, count: 1, comps: [{ id: 3, name: "Aktuell", layers: 1 }] });
  const { user, update, execute } = setup();
  await user.click(screen.getByRole("button", { name: "Verwendet in …" }));
  expect(await screen.findByText("Verwendungen werden geladen …")).toBeTruthy();
  update(1, true);
  const row = await screen.findByRole("menuitem", { name: /Aktuell/ });
  expect(row.getAttribute("aria-disabled")).toBe("true");
  await act(async () => finish(used));
  expect(screen.queryByRole("menuitem", { name: /Titel/ })).toBeNull();
  expect(execute).not.toHaveBeenCalled();
});

it("adds stable IDs only when both name and location coincide", async () => {
  const client = new QueryClient();
  const sameFolder = indexProjectItems(index.items.map(item => ({ ...item, parent: item.type === "Composition" ? 1 : item.parent })));
  vi.mocked(engineCall).mockReset().mockResolvedValue(used);
  const user = userEvent.setup();
  render(<QueryClientProvider client={client}><ProjectUsageMenu itemId={2} index={sameFolder} generation={1} revision={0} busy={false} execute={vi.fn()} /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Verwendet in …" }));
  expect(await screen.findByRole("menuitem", { name: /Medien · #3/ })).toBeTruthy();
  expect(screen.getByRole("menuitem", { name: /Medien · #4/ })).toBeTruthy();
});
