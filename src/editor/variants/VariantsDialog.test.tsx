import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, domAnimation } from "motion/react";
import { beforeEach, expect, it, vi } from "vitest";
import { VariantsDialog } from "./VariantsDialog";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), engineCall: vi.fn(), license: { state: "trial", daysLeft: 3 } as Record<string, unknown> }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: mocks.invoke }));
vi.mock("../lib/engine", () => ({ engineCall: mocks.engineCall }));
vi.mock("../export/lib/export-destination", () => ({ chooseExportFolder: vi.fn().mockResolvedValue("/out") }));

const comp = { id: 1, name: "Card", width: 400, height: 200, duration: 2, frameRate: 25, layers: [] };
const project = { path: null, dirty: false, time: 0, selectedLayers: [], items: [{ id: 1, name: "Card", type: "Composition", duration: 2 }] };
const row = (id: string, errors: { code: string; column?: string }[] = [], warnings: { code: string; column?: string }[] = []) => ({ id, name: `Card · ${id}`, output: `/out/${id}.mp4`, errors, warnings });

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.engineCall.mockReset();
  mocks.license = { state: "trial", daysLeft: 3 };
  mocks.invoke.mockImplementation((command: string) => {
    if (command === "license_status") return Promise.resolve(mocks.license);
    if (command === "variants_queue") return Promise.resolve({ queued: 2, items: [5, 6] });
    return Promise.reject(new Error(command));
  });
});

function setup() {
  const onOpenChange = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <LazyMotion features={domAnimation}>
      <QueryClientProvider client={client}>
        <VariantsDialog open onOpenChange={onOpenChange} project={project} comp={comp} />
      </QueryClientProvider>
    </LazyMotion>,
  );
  return { user: userEvent.setup(), onOpenChange };
}

async function loadCsv(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.upload(screen.getByLabelText("CSV-Datei"), new File([text], "rows.csv", { type: "text/csv" }));
}

it("checks every row and queues the table once all rows are ready", async () => {
  mocks.engineCall.mockResolvedValue({ columns: [{ name: "id", status: "id" }, { name: "Titel", status: "control" }], problems: [], rows: [row("a"), row("b")], maxRows: 50 });
  const { user, onOpenChange } = setup();
  await user.click(screen.getByRole("button", { name: "Ordner wählen" }));
  await loadCsv(user, "id,Titel\na,Eins\nb,Zwei\n");
  const table = await screen.findByRole("table");
  expect(within(table).getAllByText("Bereit")).toHaveLength(2);
  expect(within(table).getByText("Zwei")).toBeTruthy();
  expect(mocks.engineCall).toHaveBeenLastCalledWith("variants.plan", { comp: 1, folder: "/out", format: "h264", columns: ["id", "Titel"], rows: [["a", "Eins"], ["b", "Zwei"]] });
  await user.click(screen.getByRole("button", { name: "Einreihen" }));
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(mocks.invoke).toHaveBeenCalledWith("variants_queue", { params: { comp: 1, folder: "/out", format: "h264", columns: ["id", "Titel"], rows: [["a", "Eins"], ["b", "Zwei"]], acceptWarnings: false } });
});

it("blocks rows with errors and asks to confirm warnings", async () => {
  mocks.engineCall.mockResolvedValue({ columns: [], problems: [], rows: [row("a", [{ code: "text-overflow", column: "Titel" }]), row("b", [], [{ code: "text-wide", column: "Titel" }])], maxRows: 50 });
  const { user } = setup();
  await loadCsv(user, "id,Titel\na,x\nb,y\n");
  expect(await screen.findByText("Titel: Text läuft über")).toBeTruthy();
  expect(screen.getByText("Titel: Text breiter als Bild")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Einreihen" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("checkbox")).toBeTruthy();
});

it("reports unreadable files and the Pro notice after the trial", async () => {
  mocks.license = { state: "expired" };
  mocks.engineCall.mockResolvedValue({ columns: [], problems: [], rows: [row("a")], maxRows: 50 });
  const { user } = setup();
  await loadCsv(user, 'id\n"a');
  expect((await screen.findByRole("alert")).textContent).toContain("Anführungszeichen");
  await loadCsv(user, "id\na\n");
  expect(await screen.findByText(/gehören zu l8editor Pro/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Einreihen" }).hasAttribute("disabled")).toBe(true);
});

it("asks again to confirm warnings when the plan changes", async () => {
  mocks.engineCall.mockResolvedValue({ columns: [], problems: [], rows: [row("a", [], [{ code: "text-wide", column: "Titel" }])], maxRows: 50 });
  const { user } = setup();
  await loadCsv(user, "id,Titel\na,x\n");
  await user.click(await screen.findByRole("checkbox"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Einreihen" }).hasAttribute("disabled")).toBe(false));
  await user.click(screen.getByRole("button", { name: "Ordner wählen" }));
  await waitFor(() => expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false"));
  expect(screen.getByRole("button", { name: "Einreihen" }).hasAttribute("disabled")).toBe(true);
});
