import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthProviderProps } from "./types/auth-provider";
import { AuthProvider } from "./auth-provider";

const state = vi.hoisted(() => ({ client: null as object | null }));
vi.mock("@/convex/lib/client", () => ({ get convexClient() { return state.client; } }));
vi.mock("convex/react", () => ({
  ConvexProvider: ({ children }: AuthProviderProps) => <div data-testid="backend-provider">{children}</div>,
}));
vi.mock("./native-session-provider", () => ({ NativeSessionProvider: () => { throw new Error("Login must remain disabled"); } }));
vi.mock("./native-backend", () => ({ NativeBackend: vi.fn() }));
vi.mock("@/convex/backend-heartbeat", () => ({ BackendHeartbeat: () => null }));
vi.mock("./auth-gate", () => ({ AuthGate: () => { throw new Error("Login gate must be bypassed"); } }));

afterEach(() => { cleanup(); state.client = null; });

describe("local-only startup", () => {
  it.each([null, {}])("opens the editor without mounting remote providers (client=%s)", (client) => {
    state.client = client;
    render(<AuthProvider>Editor content</AuthProvider>);
    expect(screen.getByText("Editor content")).toBeTruthy();
    expect(screen.queryByTestId("backend-provider")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
