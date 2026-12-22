export interface ProjectState {
  path: string | null;
  generation: number;
  setPath: (path: string | null) => void;
  replace: (path: string | null) => void;
}
