import { Check, ChevronDown, Circle, CircleDot } from "lucide-react";
import { m } from "motion/react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { StudioTaskListProps } from "./types/studio-task-list";

const MARKS = { open: <Circle size={12} aria-label="Offen" />, active: <CircleDot size={12} aria-label="In Arbeit" />, done: <Check size={12} aria-label="Erledigt" /> };

export function StudioTaskList({ tasks, running }: StudioTaskListProps) {
  const id = useId();
  const { duration } = useMotionFeedback();
  const [open, setOpen] = useState(false);
  const done = tasks.filter((task) => task.state === "done").length;
  const current = tasks.find((task) => task.state === "active") ?? tasks.find((task) => task.state === "open");
  return <section className="studio-tasks" aria-label="Aufgaben" data-running={running || undefined}>
    <Button variant="ghost" className="studio-tasks-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <span className="studio-tasks-meter" aria-hidden="true">{tasks.map((task, index) => <span key={`${index}-${task.title}`} data-state={task.state} />)}</span>
      <span className="studio-tasks-current">{current?.title ?? "Alles erledigt"}</span>
      <span className="studio-tasks-count">{done} von {tasks.length}</span>
      <m.span aria-hidden="true" animate={{ rotate: open ? 180 : 0 }} transition={{ duration }}><ChevronDown size={13} /></m.span>
    </Button>
    <m.div id={id} className="studio-tasks-body" initial={false} animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }} transition={{ duration }} inert={!open}>
      <ol>{tasks.map((task, index) => <li key={`${index}-${task.title}`} data-state={task.state}>{MARKS[task.state]}<span>{task.title}</span></li>)}</ol>
    </m.div>
  </section>;
}
