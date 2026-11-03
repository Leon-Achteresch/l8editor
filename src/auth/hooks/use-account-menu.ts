import { useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import type { AccountMenuProps } from "../types/account-menu";

export function useAccountMenu({ onSignOut, onProfile }: AccountMenuProps) {
  const locked = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (signingOut: boolean) => {
    if (locked.current) return;
    locked.current = true; setPending(true); setError(null);
    try {
      if (signingOut && isTauri() && document.querySelector(".editor") && !await protectUnsavedProject("Abmelden", true)) return;
      await (signingOut ? onSignOut() : onProfile());
      setOpen(false);
    } catch {
      setError(signingOut ? "Abmelden fehlgeschlagen. Erneut versuchen." : "Profil konnte nicht geöffnet werden. Erneut versuchen.");
    } finally { locked.current = false; setPending(false); }
  };
  return { open, pending, error, setOpen: (next: boolean) => { if (!locked.current) setOpen(next); },
    signOut: () => run(true), openProfile: () => run(false) };
}
