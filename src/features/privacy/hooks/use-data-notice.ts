import { useState } from "react";
import { readAccepted, storeAccepted } from "../lib/accepted-recipients";
import type { DataRecipient } from "../types/data-recipient";

export function useDataNotice(recipient: DataRecipient | null) {
  const [accepted, setAccepted] = useState(readAccepted);
  const pending = recipient !== null && !accepted.includes(recipient.key) ? recipient : null;

  function accept() {
    if (!pending) return;
    const next = [...accepted, pending.key];
    setAccepted(next);
    storeAccepted(next);
  }

  return { pending, accept };
}
