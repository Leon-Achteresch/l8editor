import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { StudioThreadTitleFieldProps } from "./types/studio-sidebar";

const MAX_TITLE = 120;

export function StudioThreadTitleField({ title, onDone }: StudioThreadTitleFieldProps) {
  const [value, setValue] = useState(title);
  const finished = useRef(false);
  const finish = (next: string | null) => {
    if (finished.current) return;
    finished.current = true;
    onDone(next?.trim() || null);
  };
  return <Input className="studio-thread-rename" aria-label="Chat umbenennen" autoFocus maxLength={MAX_TITLE} value={value}
    onFocus={(event) => event.target.select()} onChange={(event) => setValue(event.target.value)} onClick={(event) => event.stopPropagation()}
    onBlur={() => finish(value)} onKeyDown={(event) => {
      if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
      event.preventDefault();
      event.stopPropagation();
      finish(event.key === "Enter" ? value : null);
    }} />;
}
