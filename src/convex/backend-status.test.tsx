import { render, screen } from "@testing-library/react";
import { useConvexConnectionState, useQuery } from "convex/react";
import { describe, expect, it, vi } from "vitest";
import { BackendStatus } from "./backend-status";

vi.mock("convex/react", () => ({
  useConvexConnectionState: vi.fn(),
  useQuery: vi.fn(),
}));

describe("backend connection status", () => {
  it("shows connecting and skips the health subscription while offline", () => {
    vi.mocked(useConvexConnectionState).mockReturnValue({ isWebSocketConnected: false, hasInflightRequests: false, timeOfOldestInflightRequest: null, hasEverConnected: false, connectionCount: 0, connectionRetries: 0, inflightMutations: 0, inflightActions: 0 });
    render(<BackendStatus />);
    expect(screen.getByRole("status").textContent).toContain("connecting");
    expect(useQuery).toHaveBeenCalledWith(expect.anything(), "skip");
  });

  it("shows loading until the deployed backend answers, then connected", () => {
    vi.mocked(useConvexConnectionState).mockReturnValue({ isWebSocketConnected: true, hasInflightRequests: false, timeOfOldestInflightRequest: null, hasEverConnected: true, connectionCount: 1, connectionRetries: 0, inflightMutations: 0, inflightActions: 0 });
    vi.mocked(useQuery).mockReturnValue(undefined);
    const view = render(<BackendStatus />);
    expect(screen.getByRole("status").textContent).toContain("checking backend");
    vi.mocked(useQuery).mockReturnValue({ status: "ok" });
    view.rerender(<BackendStatus />);
    expect(screen.getByRole("status").textContent).toContain("connected");
  });
});
