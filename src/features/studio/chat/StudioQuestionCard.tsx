import { MessageCircleQuestion } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { questionsSchema } from "../lib/studio-tool-schemas";
import { answerOf, answerText, givenAnswer, NO_ANSWER } from "./lib/question-answers";
import { StudioQuestion } from "./StudioQuestion";
import type { StudioQuestionCardProps } from "./types/studio-chat-props";

export function StudioQuestionCard({ id, input, answer, open, onAnswer }: StudioQuestionCardProps) {
  const [answers, setAnswers] = useState([NO_ANSWER]);
  const parsed = questionsSchema.safeParse(input);
  if (!parsed.success) return <p className="studio-remark">Die Rückfrage ist unvollständig. Schreib einfach, wie es weitergehen soll.</p>;
  const { questions } = parsed.data;
  if (answer !== null) return <dl className="studio-questions" data-answered="">{questions.map(({ question }) => <div key={question}><dt>{question}</dt><dd>{givenAnswer(answer, question) ?? "Nicht beantwortet"}</dd></div>)}</dl>;
  const complete = questions.every((_, index) => answerOf(answers[index] ?? NO_ANSWER));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (complete && open) onAnswer(answerText(questions, answers));
  };
  const change = (index: number, value: string[], own: string) => {
    const next = questions.map((_, position) => position === index ? { value, own } : answers[position] ?? NO_ANSWER);
    setAnswers(next);
    if (questions.length === 1 && !questions[0].multiple && value.length && open) onAnswer(answerText(questions, next));
  };
  return <form className="studio-questions" aria-label="Rückfrage der KI" onSubmit={submit}>
    <header><MessageCircleQuestion size={14} aria-hidden="true" />Rückfrage</header>
    <fieldset disabled={!open}>{questions.map((question, index) => <StudioQuestion key={`${id}-${index}`} question={question} {...(answers[index] ?? NO_ANSWER)} onChange={(value, own) => change(index, value, own)} />)}</fieldset>
    <footer><Button type="submit" size="sm" disabled={!complete || !open}>Antworten</Button></footer>
  </form>;
}
