import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Pause, Play } from "lucide-react";
import { expect, it, vi } from "vitest";
import { ActionSwapButton } from "./action-swap";

it("cycles icon actions with the shared accessible icon button", async () => {
  const change = vi.fn();
  const user = userEvent.setup();
  render(
    <ActionSwapButton
      size="icon"
      onValueChange={change}
      items={[
        { id: "play", label: "Play", icon: <Play /> },
        { id: "pause", label: "Pause", icon: <Pause /> },
      ]}
    />,
  );
  const play = screen.getByRole("button", { name: "Play" });
  expect(play.getAttribute("type")).toBe("button");
  await user.click(play);
  expect(change).toHaveBeenCalledWith("pause", expect.objectContaining({ id: "pause" }));
  expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
});
