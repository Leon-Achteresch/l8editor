export interface NativeAuthConfig {
  projectId: string;
  endpoint: string;
  convexSite: string;
}

export interface AuthUser {
  id: string;
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  imageUrl: string | null;
}

export interface EmailChallenge {
  email: string;
  expiresAt: string;
  phrase: string;
}

export interface AuthSession {
  isLoaded: boolean;
  user: AuthUser | null;
  error: string | null;
  requestCode: (email: string) => Promise<EmailChallenge>;
  signIn: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
}
