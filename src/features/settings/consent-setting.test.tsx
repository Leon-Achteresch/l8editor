import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ConsentSetting } from "./consent-setting";

const { invoke, toast } = vi.hoisted(() => ({ invoke: vi.fn(), toast: { error: vi.fn() } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));
vi.mock("@/lib/toast", () => ({ toast }));

it("takes back the consent for GitHub alone and shows the old state when that fails", async () => {
  const user = userEvent.setup();
  invoke.mockResolvedValue({ googleFonts: true, githubSkills: true });
  render(<ConsentSetting topic="skills" />);
  const allowed = await screen.findByRole("switch", { name: /Auf GitHub nach Skills suchen/, checked: true });
  expect(invoke).toHaveBeenLastCalledWith("studio_skill_consent");
  invoke.mockRejectedValueOnce("Kein Platz");
  await user.click(allowed);
  expect(invoke).toHaveBeenLastCalledWith("studio_skill_consent_set", { githubSkills: false });
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(allowed.getAttribute("aria-checked")).toBe("true");
  invoke.mockResolvedValueOnce({ googleFonts: true, githubSkills: false });
  await user.click(allowed);
  await waitFor(() => expect(allowed.getAttribute("aria-checked")).toBe("false"));
});
