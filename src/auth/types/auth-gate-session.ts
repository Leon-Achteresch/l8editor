export interface AuthGateSession {
  userId: string | null;
  verified: boolean;
  awaitingReset: boolean;
}
