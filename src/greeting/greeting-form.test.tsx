import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke } from "@tauri-apps/api/core";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { GreetingForm } from "./greeting-form";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), isTauri: () => true }));

const clients: ReturnType<typeof createQueryClient>[] = [];

afterEach(() => clients.splice(0).forEach((client) => client.clear()));

function renderForm() {
  const client = createQueryClient();
  clients.push(client);
  return render(
    <StrictMode>
      <AppProviders queryClient={client}>
        <GreetingForm />
      </AppProviders>
    </StrictMode>,
  );
}

describe("greeting integration", () => {
  it("runs a validated query on submit and renders its response", async () => {
    const user = userEvent.setup();
    vi.mocked(invoke).mockResolvedValue("Hello, Leon!");
    renderForm();
    expect(invoke).not.toHaveBeenCalled();

    await user.type(screen.getByRole("textbox"), " Leon ");
    await user.click(screen.getByRole("button", { name: "Greet" }));

    expect(await screen.findByText("Hello, Leon!")).toBeTruthy();
    expect(invoke).toHaveBeenCalledExactlyOnceWith("greet", { name: "Leon" });
  });

  it("debounces validation and cancels pending work on unmount", () => {
    vi.useFakeTimers();
    const view = renderForm();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " " } });
    act(() => vi.advanceTimersByTime(299));
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("alert").textContent).toBe("Enter a name.");

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Leon" } });
    view.unmount();
    act(() => vi.advanceTimersByTime(300));
    expect(invoke).not.toHaveBeenCalled();
  });

  it("validates immediately on submit without waiting for debounce", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: "Greet" }));
    expect(screen.getByRole("alert").textContent).toBe("Enter a name.");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("focuses the name field with the platform shortcut and unregisters on unmount", () => {
    const view = renderForm();
    fireEvent.keyDown(document, { key: "k", code: "KeyK", ctrlKey: true });
    fireEvent.keyUp(document, { key: "k", code: "KeyK", ctrlKey: true });
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
    view.unmount();

    const event = new KeyboardEvent("keydown", {
      key: "k", code: "KeyK", ctrlKey: true, bubbles: true, cancelable: true,
    });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("renders native errors instead of dropping rejected promises", async () => {
    const user = userEvent.setup();
    vi.mocked(invoke).mockRejectedValue("Native command failed");
    renderForm();
    await user.type(screen.getByRole("textbox"), "Leon");
    await user.click(screen.getByRole("button", { name: "Greet" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Native command failed");
  });
});
