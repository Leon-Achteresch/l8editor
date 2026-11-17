import { TextSearch } from "lucide-react";
import type { TextReplaceEmptyProps } from "./types/text-replace";

export function TextReplaceEmpty({ title,children }: TextReplaceEmptyProps) {
  return <div className="text-replace-empty">
    <TextSearch aria-hidden="true" />
    <p className="text-replace-empty-title">{title}</p>
    {children && <p className="text-replace-empty-text">{children}</p>}
  </div>;
}
