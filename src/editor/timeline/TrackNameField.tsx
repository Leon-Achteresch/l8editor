import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { TrackNameFieldProps } from "./types/track-header";

const NAME_LIMIT = 80;

export function TrackNameField({ name, onCommit, onClose }: TrackNameFieldProps) {
  const [value, setValue] = useState(name);
  const done = useRef(false);
  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    const next = value.trim();
    if (commit && next && next !== name) onCommit(next);
    onClose();
  };
  return <Input autoFocus className="track-name-field" aria-label="Spurname" maxLength={NAME_LIMIT} value={value} onChange={(event) => setValue(event.target.value)} onFocus={(event) => event.target.select()}
    onBlur={() => finish(true)} onKeyDown={(event) => { if (event.key === "Enter") finish(true); if (event.key === "Escape") { event.stopPropagation(); finish(false); } }} />;
}
