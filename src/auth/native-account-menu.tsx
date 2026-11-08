import { useState } from "react";
import { AccountMenu } from "./AccountMenu";
import { NativeAccountDialog } from "./native-account-dialog";
import { useAuthSession } from "./hooks/use-auth-session";
export function NativeAccountMenu() {
  const session = useAuthSession();
  const [open, setOpen] = useState(false);
  return <><AccountMenu onSignOut={session.signOut} onProfile={() => setOpen(true)} /><NativeAccountDialog open={open} onOpenChange={setOpen} /></>;
}
