import { useState } from "react";
import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { CommandPalette } from "@/components/motion/command-palette";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";
import { Input } from "./input";

function ControlledDialog({ onCloseAutoFocus, children }: { onCloseAutoFocus?: (event: Event) => void; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <MotionProvider>
    <button onClick={() => setOpen(true)}>Öffnen</button>
    <button>Daneben</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent size="lg" onCloseAutoFocus={onCloseAutoFocus}><DialogTitle>Titel</DialogTitle><DialogDescription>Text</DialogDescription>{children}</DialogContent>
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

it("remembers the opener even when a field inside the dialog focuses itself", async () => {
  const user = userEvent.setup();
  render(<ControlledDialog><Input aria-label="Feld" autoFocus /></ControlledDialog>);
  const opener = screen.getByRole("button", { name: "Öffnen" });
  await user.click(opener);
  expect(document.activeElement).toBe(await screen.findByRole("textbox", { name: "Feld" }));
  await user.keyboard("{Escape}");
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

function PaletteDialog() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [open, setOpen] = useState(false);
  return <MotionProvider>
    <button onClick={() => setPaletteOpen(true)}>Befehle suchen</button>
    <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={[{ id: "rename", label: "Umbenennen", onSelect: () => setOpen(true) }]} />
    {open && <Dialog open onOpenChange={setOpen}>
      <DialogContent><DialogTitle>Titel</DialogTitle><DialogDescription>Text</DialogDescription><Input aria-label="Feld" autoFocus /></DialogContent>
    </Dialog>}
  </MotionProvider>;
}

it("returns focus past a closed command palette to the control behind it", async () => {
  const user = userEvent.setup();
  render(<PaletteDialog />);
  const opener = screen.getByRole("button", { name: "Befehle suchen" });
  await user.click(opener);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("combobox")));
  await user.keyboard("umbenennen{ArrowDown}{Enter}");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Feld" })));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(opener));
});

function MenuDialog() {
  const [open, setOpen] = useState(false);
  return <MotionProvider>
    <DropdownMenu>
      <DropdownMenuTrigger>Neue Ebene</DropdownMenuTrigger>
      <DropdownMenuContent><DropdownMenuItem onSelect={() => setOpen(true)}>Vektorisieren</DropdownMenuItem></DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent><DialogTitle>Titel</DialogTitle><DialogDescription>Text</DialogDescription></DialogContent>
    </Dialog>
  </MotionProvider>;
}

it("returns focus to the menu button when a menu item opened the dialog", async () => {
  const user = userEvent.setup();
  render(<MenuDialog />);
  await user.click(screen.getByRole("button", { name: "Neue Ebene" }));
  await user.click(await screen.findByRole("menuitem", { name: "Vektorisieren" }));
  await screen.findByRole("dialog", { name: "Titel" });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Neue Ebene" })));
});
