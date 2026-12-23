import { useEffect, useState } from "react";
import { useAfterStart } from "@/hooks/use-after-start";

const NO_TERMS: readonly string[] = [];

export function useGlossaryTerms() {
  const started = useAfterStart(true);
  const [terms, setTerms] = useState(NO_TERMS);
  useEffect(() => {
    if (!started) return;
    let current = true;
    void import("../lib/glossary").then(({ GLOSSARY, GLOSSARY_IDS }) => { if (current) setTerms(GLOSSARY_IDS.map((id) => GLOSSARY[id].term)); });
    return () => { current = false; };
  }, [started]);
  return terms;
}
