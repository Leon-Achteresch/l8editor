export interface OpenProject {
  path: string | null;
  epoch: number;
}

export interface ProjectState extends OpenProject {
  userEpoch: number | null;
  markOpenedByUser: (epoch: number) => void;
  setProject: (path: string | null, epoch: number) => void;
}
