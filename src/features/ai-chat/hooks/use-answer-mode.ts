import { useState } from "react";
import type { AnswerMode } from "../types/answer-mode";

const STORAGE_KEY = "l8editor:ai-answer-mode";

function storedMode(): AnswerMode {
  try { return localStorage.getItem(STORAGE_KEY) === "show" ? "show" : "do"; } catch { return "do"; }
}

export function useAnswerMode() {
  const [mode, setMode] = useState(storedMode);
  function choose(next: AnswerMode) {
    setMode(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { return; }
  }
  return { mode, choose };
}
