import type { StudioStyle } from "./studio-style";

export interface StudioStylesState {
  styles: StudioStyle[];
  status: "loading" | "ready" | "failed";
  error: string | null;
  load: () => Promise<void>;
  save: (style: StudioStyle) => Promise<void>;
  remove: (id: string) => Promise<void>;
}
