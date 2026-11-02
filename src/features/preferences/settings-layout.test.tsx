import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { useUiStore } from "@/stores/ui-store";
import { AppearanceSettings } from "./appearance-settings";
import { SettingsLayout } from "./settings-layout";

beforeEach(() => useUiStore.setState({ theme: "system" }));

it.each(["compact", "previews"] as const)("changes the theme through the %s appearance controls", async (layout) => {
  const user = userEvent.setup();
  render(<AppearanceSettings layout={layout} />);
  const options = screen.getByRole("group", { name: "Erscheinungsbild" });
  expect(within(options).getByRole("button", { name: "System" }).getAttribute("aria-pressed")).toBe("true");
  await user.click(within(options).getByRole("button", { name: "Dunkel" }));
  expect(useUiStore.getState().theme).toBe("dark");
  expect(within(options).getByRole("button", { name: "Dunkel" }).getAttribute("aria-pressed")).toBe("true");
  expect(within(options).getByRole("button", { name: "System" }).getAttribute("aria-pressed")).toBe("false");
});

it("keeps both settings routes and the return to the editor reachable", () => {
  render(<SettingsLayout section="health" title="Systemstatus" description="Verbindungen und Laufzeitumgebung."><p>Verbindungsstatus</p></SettingsLayout>);
  const navigation = screen.getByRole("navigation", { name: "Einstellungsbereiche" });
  expect(within(navigation).getByRole("link", { name: "App & Updates" }).getAttribute("href")).toBe("#/settings/desktop");
  expect(within(navigation).getByRole("link", { name: "Systemstatus" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("link", { name: "Zum Editor" }).getAttribute("href")).toBe("#/");
  expect(within(screen.getByRole("region", { name: "Systemstatus" })).getByText("Verbindungsstatus")).toBeTruthy();
});
