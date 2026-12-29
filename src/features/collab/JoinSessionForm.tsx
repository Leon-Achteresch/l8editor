import { useState } from "react";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import { useCollabAction } from "./hooks/use-collab-action";
import { joinSession } from "./lib/collab-api";
import type { CollabFormProps } from "./types/view";

const CODE_LIMIT = 32;

export function JoinSessionForm({ name, onDone }: CollabFormProps) {
  const [code, setCode] = useState("");
  const { pending, error, run } = useCollabAction();
  const join = async () => {
    let joined = false;
    const done = await run(async () => {
      if (!await protectUnsavedProject("Beitreten", true)) return;
      await joinSession(name, code);
      joined = true;
    });
    if (done && joined) onDone();
  };
  return <form className="collab-form" onSubmit={(event) => { event.preventDefault(); void join(); }}>
    <label className="studio-field"><GlossaryTerm>Einladungscode</GlossaryTerm><Input className="collab-code-input" value={code} maxLength={CODE_LIMIT} autoComplete="off" spellCheck={false} placeholder="16 Zeichen, zum Beispiel aus dem Chat" onChange={(event) => setCode(event.target.value)} /></label>
    <p className="studio-note">Das gemeinsame Projekt ersetzt das gerade geöffnete.</p>
    {error && <p role="alert" className="studio-error">{error}</p>}
    <Button type="submit" disabled={pending || !name.trim() || !code.trim()}>{pending ? "Wird verbunden …" : "Beitreten"}</Button>
  </form>;
}
