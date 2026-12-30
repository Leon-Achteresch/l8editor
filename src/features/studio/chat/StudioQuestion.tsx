import { Check } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StudioQuestionProps } from "./types/studio-chat-props";

export function StudioQuestion({ question, value, own, onChange }: StudioQuestionProps) {
  const id = useId();
  const { question: text, options, multiple } = question;
  const toggle = (option: string) => {
    if (!multiple) { onChange([option], ""); return; }
    onChange(value.includes(option) ? value.filter((chosen) => chosen !== option) : [...value, option], own);
  };
  return <div className="studio-question" role="group" aria-labelledby={id}>
    <strong id={id}>{text}{multiple && <small>Mehrere möglich</small>}</strong>
    {options.length > 0 && <div className="studio-question-options">{options.map((option) => <Button key={option} variant="outline" size="sm" aria-pressed={value.includes(option)} onClick={() => toggle(option)}>
      {value.includes(option) && <Check aria-hidden="true" />}{option}
    </Button>)}</div>}
    <Input data-studio-control="field" aria-label={`Eigene Antwort: ${text}`} placeholder="Eigene Antwort …" value={own} onChange={(event) => onChange(multiple ? value : [], event.target.value)} />
  </div>;
}
