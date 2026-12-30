import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { sourceName } from "./lib/skill-source";
import { useStudioSkills } from "./lib/skills-store";
import { StudioSkillFile } from "./StudioSkillFile";
import type { StudioSkillPreviewViewProps } from "./types/studio-skill-props";

const SHORT_COMMIT = 7;

export function StudioSkillPreviewView({ preview }: StudioSkillPreviewViewProps) {
  const { id, name, url, commit, license, files } = preview;
  const { add, back } = useStudioSkills.getState();
  const [adding, setAdding] = useState(false);
  const updates = files.some((file) => file.before !== null);
  const changed = updates ? files.filter((file) => file.before !== file.text) : files;
  const save = async () => {
    setAdding(true);
    try {
      await add(id);
      toast.success(updates ? `„${name}“ ist aktualisiert.` : `„${name}“ ist dabei. Mit / benutzt du ihn.`);
      back();
    } catch (cause) { toast.error(errorMessage(cause, "Der Skill konnte nicht hinzugefügt werden.")); setAdding(false); }
  };
  return <>
    <dl className="studio-skill-facts">
      <div><dt>Quelle</dt><dd title={url}>{sourceName(url)}{commit && <code>{commit.slice(0, SHORT_COMMIT)}</code>}</dd></div>
      <div><dt>Lizenz</dt><dd data-missing={license === null || undefined}>{license ?? "Keine angegeben. Nutzung nur, wenn du sie erlaubt bekommst."}</dd></div>
      <div><dt>{updates ? "Geändert" : "Dateien"}</dt><dd>{changed.length === files.length ? files.length : `${changed.length} von ${files.length}`}</dd></div>
    </dl>
    <div className="studio-skill-files" tabIndex={0} role="region" aria-label="Vollständiger Text">{changed.map((file) => <StudioSkillFile key={file.path} file={file} />)}</div>
    <footer>
      <Button size="sm" variant="ghost" onClick={back}><ArrowLeft aria-hidden="true" />Zurück</Button>
      <Button size="sm" disabled={adding} onClick={() => void save()}>{adding && <Spinner aria-hidden="true" />}{updates ? "Aktualisieren" : "Hinzufügen"}</Button>
    </footer>
  </>;
}
