import { render } from "@testing-library/react";
import { useQuery } from "convex/react";
import { expect, it, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { BackendHeartbeat } from "./backend-heartbeat";

vi.mock("convex/react", () => ({ useQuery: vi.fn() }));

it("keeps a backend subscription active independently of the current route", () => {
  const { container } = render(<BackendHeartbeat />);
  expect(useQuery).toHaveBeenCalledWith(api.health.check, {});
  expect(container.childNodes).toHaveLength(0);
});
