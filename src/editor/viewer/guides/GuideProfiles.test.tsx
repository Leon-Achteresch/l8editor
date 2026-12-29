import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { GuideProfilesPopover } from "./GuideProfilesPopover";
import fixture from "./test/guide-profile.json";
import { guideProfileSchema } from "./lib/guide-profiles";
import { GUIDE_PROFILES_KEY, writeGuideProfiles } from "./lib/guide-profile-storage";
import { engineCall } from "../../lib/engine";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
const profile = guideProfileSchema.parse(fixture);
const target = { id: 1, name: "Portrait", width: 1080, height: 1920 };
const snapshot = { comp: 1, revision: 12, document: fixture.document };
beforeEach(() => { localStorage.clear(); vi.mocked(engineCall).mockReset().mockResolvedValue(snapshot); });
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const execute = vi.fn().mockResolvedValue(true);
  const view = render(<QueryClientProvider client={client}><GuideProfilesPopover key="1:1" target={target} generation={1} revision={1} busy={false} execute={execute} /></QueryClientProvider>);
  return { ...view, client, execute, change: (generation: number, revision = 1, nextTarget = target, busy = false) => view.rerender(<QueryClientProvider client={client}><GuideProfilesPopover key={`${generation}:${nextTarget.id}`} target={nextTarget} generation={generation} revision={revision} busy={busy} execute={execute} /></QueryClientProvider>) };
}
async function open() { fireEvent.click(screen.getByRole("button", { name: "Schutzbereiche" })); await screen.findByRole("combobox", { name: "Schutzbereichsprofil" }); }
async function choose() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Schutzbereichsprofil" }));
  await user.click(screen.getByRole("option", { name: "Team Hochformat" }));
  await screen.findByRole("button", { name: "Hilfslinien ergänzen (3)" }); return user;
}

it("saves labelled existing guides locally and requires a separate explicit append confirmation", async () => {
  const view = setup(); await open(); await screen.findByText(/3 Hilfslinien/);
  fireEvent.change(screen.getByRole("textbox", { name: "Profilname" }), { target: { value: "Team Hochformat" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Plattform" }), { target: { value: "Team-Kanal" } });
  fireEvent.change(screen.getByLabelText("Geprüft am"), { target: { value: "2026-11-16" } });
  fireEvent.click(screen.getByRole("button", { name: "Aktuelle Hilfslinien lokal speichern" }));
  const apply = await screen.findByRole("button", { name: "Hilfslinien ergänzen (3)" });
  expect(apply.hasAttribute("disabled")).toBe(true); expect(view.execute).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem(GUIDE_PROFILES_KEY) ?? "{}").profiles).toEqual([profile]);
  fireEvent.click(screen.getByRole("checkbox", { name: "Hilfslinien an diese Komposition anhängen" }));
  fireEvent.click(apply);
  await waitFor(() => expect(view.execute).toHaveBeenCalledExactlyOnceWith("view.applyGuideProfile", { comp: 1, expectedRevision: 12, profile, confirmAppend: true }));
  view.client.clear();
});
it("reuses local profiles after a project switch but clears source fields, selection and confirmation", async () => {
  writeGuideProfiles([profile]); const view = setup(); await open(); await choose();
  fireEvent.click(screen.getByRole("checkbox", { name: /Hilfslinien an diese/ }));
  view.change(2); await open();
  expect(screen.getByRole("textbox", { name: "Profilname" }).getAttribute("value")).toBe("");
  expect(screen.queryByRole("checkbox")).toBeNull();
  await choose(); expect(screen.getByRole("button", { name: "Hilfslinien ergänzen (3)" }).hasAttribute("disabled")).toBe(true);
  expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("discards late inspection replies across revisions and comp changes, even with reused IDs", async () => {
  let resolve: (value: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const view = setup(); await open(); await waitFor(() => expect(engineCall).toHaveBeenCalled());
  vi.mocked(engineCall).mockResolvedValue({ ...snapshot, document: { ...fixture.document, guides: [] } });
  view.change(1, 2); await screen.findByText(/Erst Hilfslinien/);
  await act(async () => resolve(snapshot));
  expect(screen.queryByText(/3 Hilfslinien/)).toBeNull(); expect(screen.getByRole("button", { name: /Aktuelle Hilfslinien lokal/ }).hasAttribute("disabled")).toBe(true);
  view.change(2, 3, { ...target, id: 2, name: "Next" });
  await open(); await screen.findByRole("alert"); expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("preserves malformed local data and disables saving", async () => {
  localStorage.setItem(GUIDE_PROFILES_KEY, "{old"); const view = setup(); await open();
  expect((await screen.findByRole("alert")).textContent).toMatch(/bleiben erhalten/);
  expect(screen.getByRole("button", { name: /Aktuelle Hilfslinien lokal/ }).hasAttribute("disabled")).toBe(true);
  expect(engineCall).not.toHaveBeenCalled(); expect(localStorage.getItem(GUIDE_PROFILES_KEY)).toBe("{old"); view.client.clear();
});
it("blocks saving invalid metadata, duplicate names and unavailable storage", async () => {
  writeGuideProfiles([profile]); const view = setup(); await open(); await screen.findByText(/3 Hilfslinien/);
  fireEvent.click(screen.getByRole("button", { name: /Aktuelle Hilfslinien lokal/ })); await screen.findByText(/gültiges Prüfdatum/);
  fireEvent.change(screen.getByRole("textbox", { name: "Profilname" }), { target: { value: "TEAM HOCHFORMAT" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Plattform" }), { target: { value: "Team" } });
  fireEvent.change(screen.getByLabelText("Geprüft am"), { target: { value: "2026-11-16" } });
  fireEvent.click(screen.getByRole("button", { name: /Aktuelle Hilfslinien lokal/ })); await screen.findByText(/bereits vergeben/);
  fireEvent.change(screen.getByRole("textbox", { name: "Profilname" }), { target: { value: "New" } });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  fireEvent.click(screen.getByRole("button", { name: /Aktuelle Hilfslinien lokal/ })); await screen.findByText(/konnte nicht gespeichert/);
  expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("refuses removed/replaced profiles before mutation and reacts to external storage changes", async () => {
  writeGuideProfiles([profile]); const view = setup(); await open(); await choose();
  fireEvent.click(screen.getByRole("checkbox", { name: /Hilfslinien an diese/ }));
  writeGuideProfiles([]);
  fireEvent.click(screen.getByRole("button", { name: "Hilfslinien ergänzen (3)" }));
  await screen.findByRole("alert"); expect(view.execute).not.toHaveBeenCalled();
  writeGuideProfiles([profile]);
  fireEvent(window, new StorageEvent("storage", { key: GUIDE_PROFILES_KEY }));
  await screen.findByRole("button", { name: "Hilfslinien ergänzen (3)" });
  expect(screen.getByRole("button", { name: "Hilfslinien ergänzen (3)" }).hasAttribute("disabled")).toBe(true); view.client.clear();
});
it("shows inspection failures and does not offer an apply action", async () => {
  writeGuideProfiles([profile]); const view = setup(); await open();
  vi.mocked(engineCall).mockRejectedValue("Profilformat stimmt nicht überein.");
  const user = userEvent.setup(); await user.click(screen.getByRole("combobox", { name: "Schutzbereichsprofil" }));
  await user.click(screen.getByRole("option", { name: "Team Hochformat" }));
  await screen.findByText("Profilformat stimmt nicht überein."); expect(screen.queryByRole("checkbox")).toBeNull();
  expect(view.execute).not.toHaveBeenCalled(); view.client.clear();
});
it("reports failed/cancelled mutations, blocks repeated clicks and requires new consent", async () => {
  writeGuideProfiles([profile]); const view = setup(); await open(); await choose();
  let resolve: (value: boolean) => void = () => {};
  view.execute.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Hilfslinien an diese/ }));
  fireEvent.click(screen.getByRole("button", { name: "Hilfslinien ergänzen (3)" }));
  expect(screen.queryByRole("button", { name: "Hilfslinien ergänzen (3)" })).toBeNull();
  await act(async () => resolve(false)); await screen.findByText(/nicht übernommen/);
  expect((await screen.findByRole("button", { name: "Hilfslinien ergänzen (3)" })).hasAttribute("disabled")).toBe(true);
  expect(view.execute).toHaveBeenCalledTimes(1); view.client.clear();
});
