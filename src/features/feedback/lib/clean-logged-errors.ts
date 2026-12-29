import { cleanErrors } from "@/features/errors/lib/error-log";
import { readFacts } from "./feedback-client";

const COLLECT_MS = 250;
let scheduled = false;

async function clean() {
  const before = Date.now();
  try {
    const facts = await readFacts();
    if (!facts?.projectChecked) return;
    const { createRedactor } = await import("./redact");
    cleanErrors(createRedactor(facts), before);
  } catch (reason) {
    console.warn("Das Fehlerprotokoll wird erst in der Meldung bereinigt.", reason);
  }
}

export function cleanLoggedErrors() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    void clean();
  }, COLLECT_MS);
}
