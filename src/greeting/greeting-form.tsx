import { Button } from "@/components/ui/button";
import { formatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import { useDebouncer } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";
import { m } from "motion/react";
import { useRef, useState, type FormEvent } from "react";
import { hotkeys } from "@/lib/hotkeys";
import { defaultDebounceOptions } from "@/lib/pacer";
import { greetingInputSchema, greetingQueryOptions } from "./greeting";

export function GreetingForm() {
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

  return (
    <m.section initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <form onSubmit={handleSubmit} noValidate aria-busy={greeting.isFetching}>
        <label htmlFor="greet-input">
          Name <kbd>{formatForDisplay(hotkeys.focusName)}</kbd>
        </label>
        <div className="row">
          <input
            ref={inputRef}
            id="greet-input"
            value={name}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setName(value);
              setValidationError(null);
              validator.maybeExecute(value);
            }}
            placeholder="Enter a name…"
            autoComplete="given-name"
            aria-invalid={validationError !== null}
            aria-describedby={validationError ? "greet-error" : undefined}
          />
          <Button variant="ghost" type="submit" disabled={greeting.isFetching}>
            {greeting.isFetching ? "Greeting…" : "Greet"}
          </Button>
        </div>
      </form>
      {validationError && <p id="greet-error" role="alert">{validationError}</p>}
      {greeting.isError && <p role="alert">{greeting.error.message}</p>}
      <p role="status">{greeting.data}</p>
    </m.section>
  );
}
