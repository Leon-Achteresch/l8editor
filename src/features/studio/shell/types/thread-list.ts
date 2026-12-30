export type ThreadSort = "used" | "created" | "own";

export interface ThreadListState {
  sort: ThreadSort;
  closed: string[];
  projectOrder: string[];
  setSort: (sort: ThreadSort) => void;
  setOpen: (key: string, open: boolean) => void;
  closeAll: (keys: string[]) => void;
  orderProjects: (keys: string[]) => void;
}
