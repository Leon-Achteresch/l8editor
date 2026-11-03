import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ExportProgress } from "./ExportProgress";

it("reports a rejected stop request and allows retrying it", async () => {
  const execute = vi.fn().mockRejectedValueOnce(new Error("Exportprozess nicht erreichbar")).mockResolvedValue(true);
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><ExportProgress queue={{ items: [], rendering: true }} execute={execute} /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Stoppen" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Exportprozess nicht erreichbar");
  await user.click(screen.getByRole("button", { name: "Stoppen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("alert")).toBeNull();
});
