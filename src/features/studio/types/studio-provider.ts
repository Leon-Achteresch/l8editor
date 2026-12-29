import type { useStudioProvider } from "../hooks/use-studio-provider";

export type StudioProvider = ReturnType<typeof useStudioProvider>;

export interface StudioProviderProps {
  provider: StudioProvider;
}
