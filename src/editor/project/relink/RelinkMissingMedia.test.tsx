import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { ProjectOpenNotice } from "../ProjectOpenNotice";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn(), open: vi.fn() }));
vi.mock("../../lib/engine", () => ({ engineCall: mocks.engineCall }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: mocks.open }));

const report = { path: "/projects/Intro.ecproj", savedBy: "0.19.0", repaired: [], newerVersion: false };
const media = (item: number, name: string, network: string | null = null) => ({ item, name, path: `${network ?? "/gone"}/${name}`, network });
let missing = [media(1, "a.mov"), media(2, "b.mov"), media(3, "c.mov")];

beforeEach(() => {
  missing = [media(1, "a.mov"), media(2, "b.mov"), media(3, "c.mov")];
  mocks.open.mockReset();
  mocks.engineCall.mockReset();
  mocks.engineCall.mockImplementation((command: string) => {
    if (command === "footage.missing") return Promise.resolve({ missing });
    if (command === "file.relinkFootage") return Promise.resolve({ items: [
      { item: 1, status: "matched", candidates: [{ path: "/media/a.mov", confidence: "high" }] },
      { item: 2, status: "matched", candidates: [{ path: "/media/sub/b.mov", confidence: "high" }] },
      { item: 3, status: "notFound", candidates: [] },
    ] });
    return Promise.reject(new Error(command));
  });
});

function setup() {
  const execute = vi.fn().mockImplementation(() => { missing = [media(3, "c.mov")]; return Promise.resolve(true); });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MotionProvider><ProjectOpenNotice report={report} generation={1} execute={execute} /></MotionProvider></QueryClientProvider>);
  return { user: userEvent.setup(), execute };
}

it("relinks the files found in a folder in one undo step and keeps the rest listed", async () => {
  mocks.open.mockResolvedValue("/media");
  const { user, execute } = setup();
  expect(await screen.findByText("3 Mediendateien fehlen.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Ordner wählen" }));
  expect(mocks.engineCall).toHaveBeenCalledWith("file.relinkFootage", { folder: "/media", dryRun: true, wait: true });
  const list = screen.getByRole("region", { name: "Fehlende Medien" });
  expect(await within(list).findByText("→ /media/a.mov")).toBeTruthy();
  expect(within(list).getByText("Nicht gefunden")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "2 verknüpfen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Fehlende Medien verknüpfen", steps: [
    { command: "footage.relink", params: { item: 1, path: "/media/a.mov" } },
    { command: "footage.relink", params: { item: 2, path: "/media/sub/b.mov" } },
  ] });
  expect(await screen.findByText("1 Mediendatei fehlt.")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "Fehlende Medien" })).getByText("c.mov")).toBeTruthy();
});

it("lets a single entry be chosen by hand", async () => {
  mocks.open.mockResolvedValue("/elsewhere/c.mov");
  const { user, execute } = setup();
  await screen.findByText("3 Mediendateien fehlen.");
  const entry = screen.getByText("c.mov").closest("li");
  if (!entry) throw new Error("entry missing");
  await user.click(within(entry).getByRole("button", { name: "Datei wählen" }));
  await user.click(await screen.findByRole("button", { name: "1 verknüpfen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("engine.batch", { label: "Fehlende Medien verknüpfen", steps: [
    { command: "footage.relink", params: { item: 3, path: "/elsewhere/c.mov" } },
  ] }));
});

it("lets the user allow exactly one network folder and tells what was found", async () => {
  const nas = String.raw`\\nas\clips`, other = String.raw`\\nas2\clips`;
  missing = [media(1, "a.mov", nas), media(2, "b.mov", nas), media(3, "c.mov", other), media(4, "d.mov")];
  const { user, execute } = setup();
  execute.mockResolvedValue(true);
  const section = await screen.findByRole("region", { name: "Medien im Netzwerk" });
  expect(within(section).getAllByRole("listitem").map(item => item.firstChild?.textContent)).toEqual([nas, other]);
  mocks.engineCall.mockClear();
  mocks.engineCall.mockImplementation((command: string) => {
    if (command === "l8.allowMediaFolder") { missing = [media(2, "b.mov"), media(3, "c.mov", other), media(4, "d.mov")]; return Promise.resolve({ checked: 2, missing: 1, probed: 0 }); }
    return Promise.resolve({ missing });
  });
  await user.click(screen.getByRole("button", { name: `Ordner zulassen: ${nas}` }));
  expect(await within(section).findByText("1 Medium verbunden. 1 Datei im Ordner nicht gefunden.")).toBeTruthy();
  expect(mocks.engineCall.mock.calls[0]).toEqual(["l8.allowMediaFolder", { folder: nas }]);
  expect(execute).toHaveBeenCalledExactlyOnceWith("project.summary");
  await waitFor(() => expect(screen.queryByRole("button", { name: `Ordner zulassen: ${nas}` })).toBeNull());
  expect(screen.getByRole("button", { name: `Ordner zulassen: ${other}` })).toBeTruthy();
});

it("shows hidden characters of a network folder and allows the folder as it is", async () => {
  const folder = "//nas/clips\u202Egpj";
  missing = [media(1, "a.mov", folder)];
  const { user } = setup();
  const section = await screen.findByRole("region", { name: "Medien im Netzwerk" });
  expect(section.textContent).toContain("KI und verbundene Programme");
  mocks.engineCall.mockResolvedValueOnce({ checked: 1, missing: 0 });
  await user.click(within(section).getByRole("button", { name: "Ordner zulassen: //nas/clips[U+202E]gpj" }));
  expect(mocks.engineCall).toHaveBeenCalledWith("l8.allowMediaFolder", { folder });
});

it("keeps the network folder listed when it cannot be allowed", async () => {
  missing = [media(1, "a.mov", "//nas/clips")];
  const { user } = setup();
  await screen.findByRole("region", { name: "Medien im Netzwerk" });
  mocks.engineCall.mockRejectedValueOnce(new Error("Keine lokale Engine-Sitzung"));
  await user.click(screen.getByRole("button", { name: "Ordner zulassen: //nas/clips" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Keine lokale Engine-Sitzung");
  expect(screen.getByRole("button", { name: "Ordner zulassen: //nas/clips" })).toHaveProperty("disabled", false);
});

it("shows nothing when no media are missing and nothing was corrected", async () => {
  missing = [];
  setup();
  await waitFor(() => expect(mocks.engineCall).toHaveBeenCalledWith("footage.missing"));
  expect(screen.queryByRole("complementary")).toBeNull();
});
