import { useAuth, useClerk } from "@clerk/react";
import { AccountMenu } from "./AccountMenu";

export function ClerkAccountMenu() {
  const { signOut } = useAuth();
  const { openUserProfile } = useClerk();
  return <AccountMenu onSignOut={() => signOut()} onProfile={() => openUserProfile()} />;
}
