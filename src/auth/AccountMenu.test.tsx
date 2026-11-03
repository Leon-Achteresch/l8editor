import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import { AccountMenu } from "./AccountMenu";

const native = vi.hoisted(() => ({ current: true }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => native.current }));
vi.mock("@/features/desktop/lib/project-safety", () => ({ protectUnsavedProject: vi.fn() }));
beforeEach(() => { native.current = true; vi.mocked(protectUnsavedProject).mockReset().mockResolvedValue(true); });

async function setup() {
  const onSignOut = vi.fn().mockResolvedValue(undefined); const onProfile = vi.fn();
  render(<><section className="editor">Offene Arbeit</section><AccountMenu onSignOut={onSignOut} onProfile={onProfile} /></>);
  const user = userEvent.setup(); await user.click(screen.getByRole("button", { name: "Konto" }));
  return { onSignOut, onProfile, user };
}

it("opens profile management without leaving the editor", async () => {
  const { user, onProfile, onSignOut } = await setup();
  await user.click(screen.getByRole("menuitem", { name: "Konto verwalten" }));
  expect(onProfile).toHaveBeenCalledOnce(); expect(onSignOut).not.toHaveBeenCalled();
  expect(protectUnsavedProject).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(screen.getByText("Offene Arbeit")).toBeTruthy();
});

it("preserves the editor when saving is cancelled, then allows a successful retry", async () => {
  vi.mocked(protectUnsavedProject).mockResolvedValueOnce(false).mockResolvedValue(true);
  const { user, onSignOut } = await setup();
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  expect(protectUnsavedProject).toHaveBeenCalledWith("Abmelden", true);
  expect(onSignOut).not.toHaveBeenCalled(); expect(screen.getByText("Offene Arbeit")).toBeTruthy();
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  await waitFor(() => expect(onSignOut).toHaveBeenCalledOnce());
});

it("retains errors without exposing private details and retries after a failed save", async () => {
  vi.mocked(protectUnsavedProject).mockRejectedValueOnce(new Error("private-token")).mockResolvedValue(true);
  const { user, onSignOut } = await setup();
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Abmelden fehlgeschlagen. Erneut versuchen.");
  expect(screen.queryByText("private-token")).toBeNull(); expect(onSignOut).not.toHaveBeenCalled();
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  await waitFor(() => expect(onSignOut).toHaveBeenCalledOnce());
});

it("blocks repeated sign-out and profile actions while saving", async () => {
  let finish: (allowed: boolean) => void = () => {};
  vi.mocked(protectUnsavedProject).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const { onSignOut, onProfile } = await setup();
  const action = screen.getByRole("menuitem", { name: "Abmelden" });
  fireEvent.click(action); fireEvent.click(action); fireEvent.click(screen.getByRole("menuitem", { name: "Konto verwalten" }));
  expect(protectUnsavedProject).toHaveBeenCalledOnce(); expect(onProfile).not.toHaveBeenCalled();
  expect(screen.getByRole("status").textContent).toBe("Bitte warten …");
  await act(async () => { finish(true); });
  expect(onSignOut).toHaveBeenCalledOnce();
});

it("allows browser sign-out without calling unavailable native APIs", async () => {
  native.current = false;
  const { user, onSignOut } = await setup();
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  expect(onSignOut).toHaveBeenCalledOnce(); expect(protectUnsavedProject).not.toHaveBeenCalled();
});

it("shows a profile failure and keeps the menu usable", async () => {
  const { user, onProfile } = await setup(); onProfile.mockImplementationOnce(() => { throw new Error("private-profile-data"); });
  await user.click(screen.getByRole("menuitem", { name: "Konto verwalten" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Profil konnte nicht geöffnet werden. Erneut versuchen.");
  await user.click(screen.getByRole("menuitem", { name: "Konto verwalten" }));
  expect(onProfile).toHaveBeenCalledTimes(2);
});

it("retains the menu after a Clerk rejection and permits another attempt", async () => {
  const { user, onSignOut } = await setup(); onSignOut.mockRejectedValueOnce(new Error("private-session-data"));
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Abmelden fehlgeschlagen. Erneut versuchen.");
  expect(screen.queryByText("private-session-data")).toBeNull();
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  expect(onSignOut).toHaveBeenCalledTimes(2);
});
