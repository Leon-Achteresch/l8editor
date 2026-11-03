export type SignOutCallback = () => Promise<void>;

export interface SignOutActionProps {
  onSignOut: SignOutCallback;
}
