import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { createQueryClient } from "@/lib/query-client";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { fakeAudioOutputs } from "@/test/fake-audio-outputs";
import { AudioOutputSetting } from "./audio-output-setting";

beforeEach(() => useEditorSettings.setState(DEFAULT_EDITOR_SETTINGS));
afterEach(() => vi.unstubAllGlobals());

const show = () => render(<QueryClientProvider client={createQueryClient()}><AudioOutputSetting /></QueryClientProvider>);

it("lists the connected devices and remembers the choice", async () => {
  fakeAudioOutputs(["a", "b"]);
  show();
  await userEvent.click(screen.getByRole("combobox", { name: "Ausgabegerät" }));
  await userEvent.click(await screen.findByRole("option", { name: "Gerät b" }));
  expect(useEditorSettings.getState().playback.audioOutput).toEqual({ id: "b", label: "Gerät b" });
});

it("says when the chosen device is unplugged and notices it coming back", async () => {
  useEditorSettings.getState().change("playback", { audioOutput: { id: "a", label: "Gerät a" } });
  const { connect } = fakeAudioOutputs([]);
  show();
  expect(await screen.findByText(/Nicht verbunden/)).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "Ausgabegerät" }).textContent).toBe("Gerät a");
  await act(async () => connect(["a"]));
  await vi.waitFor(() => expect(screen.queryByText(/Nicht verbunden/)).toBeNull());
});

it("explains the fixed output where devices cannot be chosen", () => {
  show();
  expect(screen.getByText("Folgt dem Ausgabegerät deines Systems.")).toBeTruthy();
  expect(screen.queryByRole("combobox")).toBeNull();
});
