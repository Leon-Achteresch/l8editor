import type { FormEvent } from "react";
import { shortcutParams } from "../lib/shortcut-params";
import { useEffect, useRef, useState } from "react";

import type { ShortcutDialogProps } from "../types/shortcut-dialog";

export function useShortcutDialog({
  binding,
  execute,
  onClose,
}: Pick<ShortcutDialogProps, "binding" | "execute" | "onClose">) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const isPath = binding.command.startsWith("file.");
  const isName = binding.command === "layer.rename";
  const isTime = binding.command === "time.set";
  const simple = isPath || isName || isTime;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setFailed(false);
    try {
      const params = shortcutParams(binding.command, value);
      if (await execute(binding.command, { ...binding.params, ...params })) onClose();
      else setFailed(true);
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof SyntaxError) && cause.name !== "ZodError" ? cause.message : "Eingabe ungültig. Bitte prüfen und erneut versuchen.");
    }
  }
  return { dialog, value, setValue, error, failed, handleSubmit, isPath, isName, isTime, simple };
}
