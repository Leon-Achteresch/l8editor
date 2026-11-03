import { LogOut, UserRound } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAccountMenu } from "./hooks/use-account-menu";
import type { AccountMenuProps } from "./types/account-menu";

export function AccountMenu(props: AccountMenuProps) {
  const menu = useAccountMenu(props);
  return <DropdownMenu open={menu.open} onOpenChange={menu.setOpen}>
    <DropdownMenuTrigger asChild><IconButton size="icon-sm" title="Konto" tooltip="Konto" tooltipSide="right" icon={<UserRound size={16} />} aria-busy={menu.pending} /></DropdownMenuTrigger>
    <DropdownMenuContent side="right" align="end" className="min-w-52 max-w-72" aria-label="Konto">
      <DropdownMenuItem disabled={menu.pending} onSelect={(event) => { event.preventDefault(); void menu.openProfile(); }}><UserRound />Konto verwalten</DropdownMenuItem>
      <DropdownMenuItem disabled={menu.pending} onSelect={(event) => { event.preventDefault(); void menu.signOut(); }}><LogOut />Abmelden</DropdownMenuItem>
      {menu.pending && <p className="px-2 py-1 text-xs text-muted-foreground" role="status">Bitte warten …</p>}
      {menu.error && <p className="px-2 py-1 text-xs text-destructive" role="alert">{menu.error}</p>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
