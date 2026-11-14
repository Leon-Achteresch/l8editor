import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ProjectWorkspace } from "./ProjectWorkspace";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));

it("opens the native import dialog directly instead of requiring a typed file path", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={null} active busy={false} execute={execute} /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Importieren …" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("file.import");
  expect(screen.getByRole("region", { name: "Projekt und Medien" })).toBeTruthy();
});
