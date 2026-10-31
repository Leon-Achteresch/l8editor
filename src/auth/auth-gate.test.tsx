import type { AuthProviderProps } from "./types/auth-provider";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppNavRail } from "@/features/shell/app-nav-rail";
import { AuthGate } from "./auth-gate";

vi.mock("./profile-sync", () => ({ ProfileSync: ({ children }: AuthProviderProps) => children }));

const state = vi.hoisted(() => ({ loaded: true, signedIn: false, loading: false, authenticated: false }));
vi.mock("@clerk/react", () => ({
  useAuth: () => ({ isLoaded: state.loaded, isSignedIn: state.signedIn, signOut: vi.fn() }),
  SignIn: () => "Sign in form",
  UserButton: () => "Account menu",
}));
vi.mock("convex/react", () => ({ useConvexAuth: () => ({ isLoading: state.loading, isAuthenticated: state.authenticated }) }));
afterEach(() => { cleanup(); Object.assign(state, { loaded: true, signedIn: false, loading: false, authenticated: false }); });

describe("editor authentication", () => {
  it("shows sign in instead of the editor for anonymous users", () => {
    render(<AuthGate>Editor content</AuthGate>);
    expect(screen.queryByText("Editor content")).toBeNull();
    expect(screen.getByText("Sign in form")).toBeTruthy();
  });
  it("waits for Convex to validate the session", () => {
    Object.assign(state, { signedIn: true, loading: true });
    render(<AuthGate>Editor content</AuthGate>);
    expect(screen.getByRole("status", { name: "Account connection" })).toBeTruthy();
    expect(screen.queryByText("Editor content")).toBeNull();
  });
  it("keeps invalid backend sessions out of the editor", () => {
    state.signedIn = true;
    render(<AuthGate>Editor content</AuthGate>);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Editor content")).toBeNull();
  });
  it("shows editor and account controls after backend authentication", () => {
    Object.assign(state, { signedIn: true, authenticated: true });
    render(<AuthGate>Editor content<AppNavRail /></AuthGate>);
    expect(screen.getByText("Editor content")).toBeTruthy();
    expect(screen.getByText("Account menu")).toBeTruthy();
  });
});
