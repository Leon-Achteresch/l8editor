import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthProviderProps } from "./types/auth-provider";
import { AuthProvider } from "./auth-provider";

const state = vi.hoisted(() => ({ client: null as object | null }));
vi.mock("@/convex/lib/client", () => ({ get convexClient() { return state.client; } }));
vi.mock("convex/react", () => ({
  ConvexProvider: ({ children }: AuthProviderProps) => <div data-testid="backend-provider">{children}</div>,
}));
vi.mock("@clerk/react", () => ({
  ClerkProvider: () => { throw new Error("Login must remain disabled"); },
  useAuth: vi.fn(),
}));
vi.mock("convex/react-clerk", () => ({ ConvexProviderWithClerk: vi.fn() }));
vi.mock("@/convex/backend-heartbeat", () => ({ BackendHeartbeat: () => null }));
vi.mock("./auth-gate", () => ({ AuthGate: () => { throw new Error("Login gate must be bypassed"); } }));

afterEach(() => { cleanup(); state.client = null; });

describe("temporarily disabled authentication", () => {
  it("requires a configured backend even while development sign-in is disabled", () => {
    render(<AuthProvider>Editor content</AuthProvider>);
    expect(screen.queryByText("Editor content")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Convex-Verbindung einrichten");
  });

  it("keeps the configured backend available without requiring login", () => {
    state.client = {};
    render(<AuthProvider>Editor content</AuthProvider>);
    expect(screen.getByTestId("backend-provider").textContent).toBe("Editor content");
  });
});
