import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Settings } from "lucide-react";
import { expect, it, vi } from "vitest";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { IconButton } from "./IconButton";

it("closes the dialog with one Escape when its focused action shows a tooltip", async () => {
  const user = userEvent.setup();
  render(<Dialog defaultOpen><DialogContent aria-describedby={undefined}><DialogTitle>Options</DialogTitle><IconButton title="Action" tooltip="Action" icon={<Settings />} /></DialogContent></Dialog>);
  const action = await screen.findByRole("button", { name: "Action" });
  act(() => action.focus());
  await screen.findByRole("tooltip");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("retains a dialog whose explicit close control is disabled", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Dialog open onOpenChange={change}><DialogContent showCloseButton={false} aria-describedby={undefined}><DialogTitle>Pending</DialogTitle><IconButton title="Action" tooltip="Action" icon={<Settings />} /><DialogClose disabled>Close</DialogClose></DialogContent></Dialog>);
  const action = await screen.findByRole("button", { name: "Action" });
  act(() => action.focus());
  await user.hover(action);
  await screen.findByRole("tooltip");
  await user.keyboard("{Escape}");
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
});
