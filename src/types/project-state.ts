export interface OpenProject {
  path: string | null;
  epoch: number;
}

export interface ProjectState extends OpenProject {
  setProject: (path: string | null, epoch: number) => void;
}
