export interface StudioTask {
  title: string;
  state: "open" | "active" | "done";
}

export interface StudioTaskListProps {
  tasks: StudioTask[];
  running: boolean;
}
