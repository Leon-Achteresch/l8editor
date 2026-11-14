import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createHashHistory, createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { createAppRouter } from "@/router";

vi.mock("@/convex/lib/client", () => ({ convexConfig: { status: "missing" }, convexClient: null }));

const clients: ReturnType<typeof createQueryClient>[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

it("renders the index route, applies preferences, and recovers from unknown routes", async () => {
  const user = userEvent.setup();
  const client = createQueryClient();
  clients.push(client);
  const history = createMemoryHistory({ initialEntries: ["/"] });
  const router = createAppRouter(client, history);
  await router.load();

  render(
    <AppProviders queryClient={client}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  expect(await screen.findAllByRole("button", { name: "Projekte öffnen" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /tanstack|devtools/i })).toBeNull();
  expect(router.options.context?.queryClient).toBe(client);
  expect(screen.queryByText(/Convex:/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Einstellungen" }));
  const settings = screen.getByRole("link", { name: "App & Updates" });
  expect(settings.getAttribute("href")).toBe("#/settings/desktop");
  await user.click(settings);
  // Memory history does not consume the desktop hash link.
  await act(async () => { history.push("/settings/desktop"); });
  await user.click(await screen.findByRole("button", { name: "Dunkel" }));
  expect(document.documentElement.dataset.theme).toBe("dark");

  await act(async () => {
    history.push("/does-not-exist");
  });
  expect(await screen.findByRole("heading", { name: "Seite nicht gefunden" })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Zum Editor" }));
  expect(await screen.findAllByRole("button", { name: "Projekte öffnen" })).toBeTruthy();
});

it("reads desktop routes from the URL hash", () => {
  window.history.replaceState(null, "", "/#/does-not-exist");
  const history = createHashHistory();
  try {
    expect(history.location.pathname).toBe("/does-not-exist");
  } finally {
    history.destroy();
    window.history.replaceState(null, "", "/");
  }
});

it("renders backend diagnostics on the health route", async () => {
  const client = createQueryClient();
  clients.push(client);
  const router = createAppRouter(
    client,
    createMemoryHistory({ initialEntries: ["/settings/health"] }),
  );
  await router.load();
  render(
    <AppProviders queryClient={client}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  expect(await screen.findByRole("heading", { name: "Systemstatus" })).toBeTruthy();
  expect(screen.getAllByRole("status").some((status) => status.textContent?.includes("Convex: not configured"))).toBe(true);
  expect(screen.getByRole("link", { name: "Zum Editor" }).getAttribute("href")).toBe("#/");
});
