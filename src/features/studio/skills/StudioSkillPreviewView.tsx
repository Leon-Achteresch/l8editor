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
  const { id, name, url, commit, license, files, skipped, installed, changes } = preview;
  const { add, back } = useStudioSkills.getState();
  const [adding, setAdding] = useState(false);
  const shown = installed ? changes : files.map(({ path, text }) => ({ path, kind: "new" as const, before: null, after: text }));
  const save = async () => {
    setAdding(true);
    try {
      await add(id);
      toast.success(installed ? `„${name}“ ist aktualisiert.` : `„${name}“ ist dabei. Mit / benutzt du ihn.`);
    } catch (cause) { toast.error(errorMessage(cause, "Der Skill konnte nicht hinzugefügt werden.")); setAdding(false); }
  };
  return <>
    <dl className="studio-skill-facts">
      <div><dt>Quelle</dt><dd title={url}>{sourceName(url)}{commit && <code>{commit.slice(0, SHORT_COMMIT)}</code>}</dd></div>
      <div><dt>Lizenz</dt><dd data-missing={license === null || undefined}>{license ?? "Keine angegeben. Frag im Zweifel den Autor."}</dd></div>
      <div><dt>{installed ? "Geändert" : "Dateien"}</dt><dd>{installed ? `${changes.length} von ${files.length}` : files.length}{skipped.length > 0 && <span title={skipped.join("\n")}> · {skipped.length} ausgelassen, kein Text</span>}</dd></div>
    </dl>
    <div className="studio-skill-files" tabIndex={0} role="region" aria-label={installed ? "Unterschiede" : "Vollständiger Text"}>{shown.map((change) => <StudioSkillFile key={change.path} change={change} marked={installed} />)}</div>
    <footer>
      <Button size="sm" variant="ghost" onClick={back}><ArrowLeft aria-hidden="true" />Zurück</Button>
      <Button size="sm" disabled={adding} onClick={() => void save()}>{adding && <Spinner aria-hidden="true" />}{installed ? "Aktualisieren" : "Hinzufügen"}</Button>
    </footer>
  </>;
}
