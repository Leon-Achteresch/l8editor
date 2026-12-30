import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createPortal } from "react-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { mockResizeHitAreas } from "@/editor/layout/test/mock-resize-hit-areas";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { StudioApprovalSelect } from "../chat/StudioApprovalSelect";
import { useStudioStore } from "../lib/studio-store";
import { StudioLayout } from "./StudioLayout";

const MODELS = [{ value: "opus", label: "Opus" }, { value: "sonnet", label: "Sonnet" }];
const chooseModel = vi.fn();
const chooseScene = vi.fn();
const approval = () => useStudioStore.getState().settings.approval;

beforeEach(() => {
  mockResizeHitAreas();
  chooseModel.mockReset();
  chooseScene.mockReset();
  useStudioStore.getState().changeSettings({ approval: "ask" });
  const conversation = <>
    <StudioApprovalSelect />
    <div className="studio-composer"><MotionTextarea aria-label="Nachricht" /></div>
    {createPortal(<StudioSelect aria-label="Modell" options={MODELS} value="opus" onValueChange={chooseModel} />, document.body)}
  </>;
  render(<AppProviders queryClient={createQueryClient()}><StudioLayout narrow={false} maximized={false} onKeys={vi.fn()} sidebar={null} conversation={conversation}
    preview={<StudioSelect aria-label="Szene" options={MODELS} value="opus" onValueChange={chooseScene} />} /></AppProviders>);
});

it("writes into the message field instead of changing the approval", async () => {
  const user = userEvent.setup();
  const composer = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Nachricht" });
  act(() => screen.getByRole("combobox", { name: "Freigabe" }).focus());
  await user.keyboard("Schneide");
  expect(approval()).toBe("ask");
  expect(document.activeElement).toBe(composer);
  expect(composer.value).toBe("Schneide");
});

it("still opens the approval with the keyboard and lets the user choose", async () => {
  const user = userEvent.setup();
  act(() => screen.getByRole("combobox", { name: "Freigabe" }).focus());
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name: /Selbstständig/ }));
  expect(approval()).toBe("auto");
});

it("never changes a closed select in a panel or beside the video by typing", async () => {
  const user = userEvent.setup();
  act(() => screen.getByRole("combobox", { name: "Modell" }).focus());
  await user.keyboard("s");
  act(() => screen.getByRole("combobox", { name: "Szene" }).focus());
  await user.keyboard("s");
  expect(chooseModel).not.toHaveBeenCalled();
  expect(chooseScene).not.toHaveBeenCalled();
});
