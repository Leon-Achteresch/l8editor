import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ClerkAccountMenu } from "./ClerkAccountMenu";

const actions = vi.hoisted(() => ({ signOut: vi.fn().mockResolvedValue(undefined), openUserProfile: vi.fn() }));
vi.mock("@clerk/react", () => ({ useAuth: () => ({ signOut: actions.signOut }), useClerk: () => ({ openUserProfile: actions.openUserProfile }) }));

it("connects the shared account actions to Clerk without redirecting the project", async () => {
  render(<ClerkAccountMenu />); const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Konto" }));
  await user.click(screen.getByRole("menuitem", { name: "Konto verwalten" }));
  expect(actions.openUserProfile).toHaveBeenCalledExactlyOnceWith();
  await user.click(screen.getByRole("button", { name: "Konto" }));
  await user.click(screen.getByRole("menuitem", { name: "Abmelden" }));
  expect(actions.signOut).toHaveBeenCalledExactlyOnceWith();
});
