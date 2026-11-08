import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { afterEach, expect, it, vi } from "vitest";
import { Input } from "@/components/ui/input";
import { ProfileSync } from "./profile-sync";

const mocks = vi.hoisted(() => ({
  sync: vi.fn(),
  signOut: vi.fn(),
  user: { id: "alice", fullName: "Alice", primaryEmailAddress: { emailAddress: "alice@example.com" }, imageUrl: "https://img.clerk.com/alice.png" },
}));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: mocks.user }), useAuth: () => ({ signOut: mocks.signOut }) }));
vi.mock("convex/react", () => ({ useMutation: () => mocks.sync }));
afterEach(() => { cleanup(); mocks.sync.mockReset(); mocks.user.imageUrl = "https://img.clerk.com/alice.png"; });

const editor = () => <ProfileSync><Input aria-label="Layer name" /></ProfileSync>;

it("blocks the editor until the initial profile sync succeeds", async () => {
  mocks.sync.mockReturnValue(new Promise(() => {}));
  render(editor());
  expect(screen.getByRole("status", { name: "Profil einrichten" })).toBeTruthy();
  expect(screen.queryByLabelText("Layer name")).toBeNull();
});

it("keeps the editor mounted when a later sync fails during a reconnect", async () => {
  mocks.sync.mockResolvedValueOnce("user-id").mockRejectedValue(new Error("Sign in required"));
  const { rerender } = render(editor());
  const input = await screen.findByLabelText<HTMLInputElement>("Layer name");
  fireEvent.change(input, { target: { value: "Title card" } });
  mocks.user.imageUrl = "https://img.clerk.com/new.png";
  rerender(editor());
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Profiländerungen konnten nicht gespeichert werden"));
  expect(screen.getByLabelText("Layer name")).toBe(input);
  expect(input.value).toBe("Title card");
});

it("explains rejected company access and offers sign-out instead of a retry", async () => {
  mocks.sync.mockRejectedValue(new ConvexError("Beta access denied"));
  render(editor());
  expect((await screen.findByRole("alert", { name: "Kein Beta-Zugang" })).textContent).toContain("Firmen-E-Mail-Adresse");
  expect(screen.queryByRole("button", { name: "Erneut versuchen" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Abmelden" }));
  await waitFor(() => expect(mocks.signOut).toHaveBeenCalled());
  expect(screen.queryByLabelText("Layer name")).toBeNull();
});
