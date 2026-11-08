import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { NativeSignIn } from "./native-sign-in";
const session = vi.hoisted(() => ({ signIn: vi.fn(), requestCode: vi.fn(), reload: vi.fn(), error: null as string | null }));
vi.mock("./hooks/use-auth-session", () => ({ useAuthSession: () => session }));
beforeEach(() => {
  session.error = null;
  session.reload.mockReset().mockResolvedValue(undefined);
  session.signIn.mockReset().mockResolvedValue(undefined);
  session.requestCode.mockReset().mockResolvedValue({ email: "alice@example.com", phrase: "calm river", expiresAt: new Date(Date.now() + 900000).toISOString() });
});
async function requestCode() {
  fireEvent.change(screen.getByLabelText("E-Mail"), { target: { value: "alice@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Code senden" }));
  return screen.findByLabelText("E-Mail-Code");
}
it("requests a code and displays the matching email security phrase", async () => {
  render(<NativeSignIn />);
  const input = await requestCode();
  expect(session.requestCode).toHaveBeenCalledWith("alice@example.com");
  expect(screen.getByText("calm river")).toBeTruthy();
  expect(input.getAttribute("autocomplete")).toBe("one-time-code");
  fireEvent.change(input, { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));
  await waitFor(() => expect(session.signIn).toHaveBeenCalledWith("123456"));
});
it("allows retrying an invalid code without disclosing provider errors", async () => {
  session.signIn.mockRejectedValue("AUTH_CODE");
  render(<NativeSignIn />);
  fireEvent.change(await requestCode(), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Code ist ungültig");
  fireEvent.click(screen.getByRole("button", { name: "Neuen Code anfordern" }));
  expect(screen.getByLabelText("E-Mail")).toBeTruthy();
});
it("keeps the email form usable after a delivery failure", async () => {
  session.requestCode.mockRejectedValue("AUTH_RATE_LIMIT");
  render(<NativeSignIn />);
  fireEvent.change(screen.getByLabelText("E-Mail"), { target: { value: "alice@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Code senden" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Zu viele Versuche");
  expect(screen.queryByLabelText("E-Mail-Code")).toBeNull();
});

it("allows retrying a locked OS session store without requesting another email code", async () => {
  session.error = "Bitte den Schlüsselbund entsperren.";
  render(<NativeSignIn />);
  fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  await waitFor(() => expect(session.reload).toHaveBeenCalledOnce());
  expect(session.requestCode).not.toHaveBeenCalled();
});
