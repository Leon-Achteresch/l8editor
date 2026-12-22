import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";

function ControlledDialog({ onCloseAutoFocus }: { onCloseAutoFocus?: (event: Event) => void }) {
  const [open, setOpen] = useState(false);
  return <MotionProvider>
    <button onClick={() => setOpen(true)}>Öffnen</button>
    <button>Daneben</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent size="lg" onCloseAutoFocus={onCloseAutoFocus}><DialogTitle>Titel</DialogTitle><DialogDescription>Text</DialogDescription></DialogContent>
    </Dialog>
  </MotionProvider>;
}

it("returns keyboard focus to the control that opened a dialog without a trigger", async () => {
  const user = userEvent.setup();
  render(<ControlledDialog />);
  const opener = screen.getByRole("button", { name: "Öffnen" });
  await user.click(opener);
  expect((await screen.findByRole("dialog", { name: "Titel" })).className).toContain("max-w-[760px]");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(opener));
});

it("leaves a custom focus target alone", async () => {
  const user = userEvent.setup();
  const restore = vi.fn((event: Event) => { event.preventDefault(); screen.getByRole("button", { name: "Daneben" }).focus(); });
  render(<ControlledDialog onCloseAutoFocus={restore} />);
  await user.click(screen.getByRole("button", { name: "Öffnen" }));
  await screen.findByRole("dialog");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(restore).toHaveBeenCalledOnce());
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Daneben" }));
});
