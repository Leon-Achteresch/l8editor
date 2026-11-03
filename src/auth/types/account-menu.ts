import type { SignOutCallback } from "./sign-out";

export interface AccountMenuProps {
  onSignOut: SignOutCallback;
  onProfile: () => void | Promise<void>;
}
