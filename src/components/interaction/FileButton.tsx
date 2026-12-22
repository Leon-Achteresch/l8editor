import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FileButtonProps } from "./types/file-button";

export function FileButton({ label, text, accept, disabled, onFile }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  return <>
    <Button type="button" variant={text ? "secondary" : "outline"} size={text ? "sm" : undefined} className="justify-start" disabled={disabled} onClick={() => input.current?.click()}>
      {!text && <FileUp size={16} aria-hidden="true" />}
      <span className="truncate">{text ?? name ?? "Datei wählen …"}</span>
    </Button>
    <Input ref={input} aria-label={label} type="file" accept={accept} hidden disabled={disabled} onChange={(event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      setName(file?.name ?? null);
      onFile(file);
    }} />
  </>;
}
