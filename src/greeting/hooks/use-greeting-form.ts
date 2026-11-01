import { useHotkey } from "@tanstack/react-hotkeys";
import { useDebouncer } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";

import { useRef, useState, type FormEvent } from "react";
import { hotkeys } from "@/lib/hotkeys";
import { defaultDebounceOptions } from "@/lib/pacer";
import { greetingInputSchema, greetingQueryOptions } from "../lib/greeting";

export function useGreetingForm() {
  const [name, setName] = useState("");
  const [submittedName, setSubmittedName] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const greeting = useQuery(greetingQueryOptions(submittedName));
  const validator = useDebouncer((value: string) => {
    const result = greetingInputSchema.safeParse({ name: value });
    setValidationError(result.success ? null : result.error.issues[0].message);
  }, defaultDebounceOptions);

  useHotkey(hotkeys.focusName, () => inputRef.current?.focus(), { ignoreInputs: false });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    validator.cancel();
    const result = greetingInputSchema.safeParse({ name });

    if (!result.success) {
      setValidationError(result.error.issues[0].message);
      inputRef.current?.focus();
      return;
    }

    setValidationError(null);
    if (submittedName === result.data.name) {
      void greeting.refetch();
    } else {
      setSubmittedName(result.data.name);
    }
  }
  return {
    name,
    setName,
    validationError,
    setValidationError,
    inputRef,
    greeting,
    validator,
    handleSubmit,
  };
}
