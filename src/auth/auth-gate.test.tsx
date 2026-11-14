import { useWorkspaceSync } from "@/convex/sync/hooks/use-workspace-sync";
vi.mock("@/convex/sync/hooks/use-workspace-sync", () => ({ useWorkspaceSync: vi.fn() }));
import type { AuthProviderProps } from "./types/auth-provider";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/features/shell/app-header";
import { Input } from "@/components/ui/input";
import { AuthGate } from "./auth-gate";

vi.mock("./profile-sync", () => ({ ProfileSync: ({ children }: AuthProviderProps) => children }));
vi.mock("./native-account-menu", () => ({ NativeAccountMenu: () => "Account menu" }));
vi.mock("./native-sign-in", () => ({ NativeSignIn: () => "Sign in form" }));

const initialState = { loaded: true, emailVerified: true, signedIn: false, userId: null as string | null, loading: false, authenticated: false, refreshing: false };
const state = vi.hoisted(() => ({ loaded: true, emailVerified: true, signedIn: false, userId: null as string | null, loading: false, authenticated: false, refreshing: false }));
const signOut = vi.hoisted(() => vi.fn());
vi.mock("./hooks/use-auth-session", () => ({
  useAuthSession: () => ({ isLoaded: state.loaded, user: state.signedIn ? { id: state.userId, subject: `appwrite:project:${state.userId}`, emailVerified: state.emailVerified } : null, signOut }),
}));
vi.mock("convex/react", () => ({ useConvexAuth: () => ({ isLoading: state.loading, isAuthenticated: state.authenticated, isRefreshing: state.refreshing }) }));
afterEach(() => { cleanup(); signOut.mockReset(); Object.assign(state, initialState); });

const editor = () => <AuthGate><Input aria-label="Layer name" /><AppHeader editorSlotRef={null} chatOpen={false} onChatToggle={() => {}} /></AuthGate>;
const layerInput = () => screen.getByLabelText<HTMLInputElement>("Layer name");

function renderAuthenticatedEditor(userId = "alice") {
  Object.assign(state, { signedIn: true, userId, loading: true });
  const view = render(editor());
  Object.assign(state, { loading: false, authenticated: true });
  view.rerender(editor());
  fireEvent.change(layerInput(), { target: { value: "Title card" } });
  return { ...view, input: layerInput() };
}

describe("editor authentication", () => {
  it("shows sign in instead of the editor for anonymous users", () => {
    render(<AuthGate>Editor content</AuthGate>);
    expect(screen.queryByText("Editor content")).toBeNull();
    expect(screen.getByText("Sign in form")).toBeTruthy();
  });
  it("waits for Convex to validate the session", () => {
    Object.assign(state, { signedIn: true, userId: "alice", loading: true });
    render(<AuthGate>Editor content</AuthGate>);
    expect(screen.getByRole("status", { name: "Kontoverbindung" })).toBeTruthy();
    expect(screen.queryByText("Editor content")).toBeNull();
  });
  it("keeps invalid backend sessions out of the editor", () => {
    Object.assign(state, { signedIn: true, userId: "alice" });
    render(<AuthGate>Editor content</AuthGate>);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Editor content")).toBeNull();
  });
  it("shows editor and account controls after backend authentication", () => {
    Object.assign(state, { signedIn: true, userId: "alice", authenticated: true });
    render(<AuthGate>Editor content<AppHeader editorSlotRef={null} chatOpen={false} onChatToggle={() => {}} /></AuthGate>);
    expect(screen.getByText("Editor content")).toBeTruthy();
    expect(screen.getByText("Account menu")).toBeTruthy();
  });
  it("keeps the editor DOM and state through a Convex reauthentication", () => {
    const { rerender, input } = renderAuthenticatedEditor();
    Object.assign(state, { loading: true, authenticated: false });
    rerender(editor());
    expect(screen.getByRole("status", { name: "Kontoverbindung" }).textContent).toBe("Verbindung wird wiederhergestellt …");
    expect(layerInput()).toBe(input);
    Object.assign(state, { loading: false, authenticated: true });
    rerender(editor());
    expect(screen.queryByRole("status", { name: "Kontoverbindung" })).toBeNull();
    expect(layerInput()).toBe(input);
    expect(input.value).toBe("Title card");
  });
  it("shows a status while Convex refreshes a rejected token", () => {
    const { rerender, input } = renderAuthenticatedEditor();
    state.refreshing = true;
    rerender(editor());
    expect(screen.getByRole("status", { name: "Kontoverbindung" })).toBeTruthy();
    expect(layerInput()).toBe(input);
  });
  it("keeps local work and the existing account menu after a failed backend reconnect", () => {
    const { rerender, input } = renderAuthenticatedEditor();
    state.authenticated = false;
    rerender(editor());
    expect(layerInput()).toBe(input);
    expect(screen.getByText("Account menu")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abmelden" })).toBeNull();
  });
  it("removes the editor immediately when the native session signs out", () => {
    const { rerender } = renderAuthenticatedEditor();
    Object.assign(state, { signedIn: false, userId: null, authenticated: false });
    rerender(editor());
    expect(screen.queryByLabelText("Layer name")).toBeNull();
    expect(screen.getByText("Sign in form")).toBeTruthy();
  });
  it("requires a fresh backend authentication after signing in again", () => {
    const { rerender } = renderAuthenticatedEditor();
    Object.assign(state, { signedIn: false, userId: null, authenticated: false });
    rerender(editor());
    Object.assign(state, { signedIn: true, userId: "alice", loading: true });
    rerender(editor());
    expect(screen.queryByLabelText("Layer name")).toBeNull();
    expect(screen.getByRole("status", { name: "Kontoverbindung" }).textContent).toBe("Konto wird verbunden …");
  });
  it("isolates a switched user even while Convex still reports the previous session", () => {
    const { rerender, input } = renderAuthenticatedEditor();
    state.userId = "bob";
    rerender(editor());
    expect(screen.queryByLabelText("Layer name")).toBeNull();
    Object.assign(state, { loading: true, authenticated: false });
    rerender(editor());
    expect(screen.queryByLabelText("Layer name")).toBeNull();
    Object.assign(state, { loading: false, authenticated: true });
    rerender(editor());
    expect(layerInput()).not.toBe(input);
    expect(layerInput().value).toBe("");
  });
});

it("prevents duplicate sign-out attempts from the initial connection error", async () => {
  Object.assign(state, { signedIn: true, userId: "alice" });
  let finish: () => void = () => {};
  signOut.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
  render(editor());
  const button = screen.getByRole("button", { name: "Abmelden" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(signOut).toHaveBeenCalledOnce();
  await act(async () => { finish(); });
});


it("reports a failed sign-out and supports retry without hiding the connection error", async () => {
  Object.assign(state, { signedIn: true, userId: "alice" });
  signOut.mockRejectedValueOnce(new Error("Network unavailable")).mockResolvedValueOnce(undefined);
  render(editor());
  fireEvent.click(screen.getByRole("button", { name: "Abmelden" }));
  expect(await screen.findByText("Abmelden fehlgeschlagen. Bitte erneut versuchen.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Abmelden" }));
  await waitFor(() => expect(screen.queryByText("Abmelden fehlgeschlagen. Bitte erneut versuchen.")).toBeNull());
  expect(signOut).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("heading", { name: "Erneut verbinden" })).toBeTruthy();
});

it("opens cached local work offline only for a previously verified signed-in account", () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  localStorage.setItem("l8editor:verified-profile:alice", "1");
  Object.assign(state, { signedIn: true, userId: "alice", loading: true });
  render(<AuthGate>Cached editor</AuthGate>);
  expect(screen.getByText("Cached editor")).toBeTruthy();
  vi.restoreAllMocks();
});
it("keeps an unverified local profile out of the editor", () => {
  Object.assign(state, { signedIn: true, userId: "alice", emailVerified: false, authenticated: false });
  render(<AuthGate>Editor content</AuthGate>);
  expect(screen.getByText("Sign in form")).toBeTruthy();
  expect(screen.queryByText("Editor content")).toBeNull();
});

it("uses the JWT subject for cloud writes while retaining the native user ID for session isolation", () => {
  Object.assign(state, { signedIn: true, userId: "alice", authenticated: true });
  render(<AuthGate>Editor content</AuthGate>);
  expect(useWorkspaceSync).toHaveBeenLastCalledWith("appwrite:project:alice");
});
