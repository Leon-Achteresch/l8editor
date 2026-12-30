import type { QuestionAnswer } from "../types/question-answer";

export const NO_ANSWER: QuestionAnswer = { value: [], own: "" };

export function answerOf({ value, own }: QuestionAnswer) {
  return [...value, own.trim()].filter(Boolean).join(", ");
}

export function answerText(questions: { question: string }[], answers: QuestionAnswer[]) {
  return questions.map(({ question }, index) => `${question}: ${answerOf(answers[index] ?? NO_ANSWER)}`).join("\n");
}

export function givenAnswer(content: string, question: string) {
  const prefix = `${question}: `;
  return content.split("\n").find((line) => line.startsWith(prefix))?.slice(prefix.length) ?? null;
}
