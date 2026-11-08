import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuthSession } from "./hooks/use-auth-session";
import type { NativeAccountDialogProps } from "./types/native-account-dialog";
export function NativeAccountDialog({ open, onOpenChange }: NativeAccountDialogProps) {
  const { user } = useAuthSession();
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
    <DialogHeader><DialogTitle>Konto</DialogTitle><DialogDescription>{user?.email}</DialogDescription></DialogHeader>
    {user?.name && <p>{user.name}</p>}
    <p>Dein Konto ist durch E-Mail-Codes geschützt. Für die nächste Anmeldung genügt deine E-Mail-Adresse.</p>
  </DialogContent></Dialog>;
}
