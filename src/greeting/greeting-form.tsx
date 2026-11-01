import { useGreetingForm } from "./hooks/use-greeting-form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatForDisplay } from "@tanstack/react-hotkeys";

import { m } from "motion/react";

import { hotkeys } from "@/lib/hotkeys";

export function GreetingForm() {
  const {
    name,
    setName,
    validationError,
    setValidationError,
    inputRef,
    greeting,
    validator,
    handleSubmit,
  } = useGreetingForm();

  return (
    <m.section initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <form onSubmit={handleSubmit} noValidate aria-busy={greeting.isFetching}>
        <label htmlFor="greet-input">
          Name <kbd>{formatForDisplay(hotkeys.focusName)}</kbd>
        </label>
        <div className="row">
          <Input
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
      {validationError && (
        <p id="greet-error" role="alert">
          {validationError}
        </p>
      )}
      {greeting.isError && <p role="alert">{greeting.error.message}</p>}
      <p role="status">{greeting.data}</p>
    </m.section>
  );
}
