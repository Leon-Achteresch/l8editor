import { useEffect, useState } from "react";
import { whenIdle } from "@/lib/when-idle";

const NO_TERMS: readonly string[] = [];

export function useGlossaryTerms() {
  const [terms, setTerms] = useState(NO_TERMS);
  useEffect(() => whenIdle(() => {
    void import("../lib/glossary").then(({ GLOSSARY, GLOSSARY_IDS }) => setTerms(GLOSSARY_IDS.map((id) => GLOSSARY[id].term)));
  }), []);
  return terms;
}
