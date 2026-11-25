import { Illustration } from "@/components/illustration/Illustration";
import type { TextReplaceEmptyProps } from "./types/text-replace";

export function TextReplaceEmpty({ title,children }: TextReplaceEmptyProps) {
  return <div className="text-replace-empty">
    <Illustration name="search" size={96} />
    <p className="text-replace-empty-title">{title}</p>
    {children && <p className="text-replace-empty-text">{children}</p>}
  </div>;
}
