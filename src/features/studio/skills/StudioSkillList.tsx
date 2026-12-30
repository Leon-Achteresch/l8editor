import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen } from "lucide-react";
import type { FormEvent } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AiChatNotice } from "@/features/ai-chat/AiChatNotice";
import { errorMessage } from "@/lib/error-message";
import { foldCommandText } from "@/lib/fold-command-text";
import { toast } from "@/lib/toast";
import { isSkillLink, skillLink } from "./lib/skill-source";
import { useStudioSkills } from "./lib/skills-store";
import { StudioFoundSkills } from "./StudioFoundSkills";
import { StudioSkillItem } from "./StudioSkillItem";

export function StudioSkillList() {
  const { skills, status, error, busy, text, found, load, look, setText, find } = useStudioSkills();
  const link = isSkillLink(text);
  const words = foldCommandText(link ? "" : text.trim());
  const shown = skills.filter(({ name, description }) => foldCommandText(`${name} ${description}`).includes(words));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void (link ? look(skillLink(text)) : find());
  };
  const chooseFolder = async () => {
    try {
      const folder = await open({ title: "Ordner mit SKILL.md wählen", directory: true, multiple: false });
      if (folder) await look(folder);
    } catch (cause) { toast.error(errorMessage(cause, "Die Ordnerauswahl ließ sich nicht öffnen.")); }
  };
  return <>
    <form className="studio-skill-search" onSubmit={submit}>
      <Input aria-label="Skills durchsuchen oder Link einfügen" placeholder="Suchen oder Link einfügen" value={text} onChange={(event) => setText(event.target.value)} />
      {(text.trim() || busy) && <Button type="submit" size="sm" disabled={busy}>{busy && <Spinner aria-hidden="true" />}{link ? "Ansehen" : "Im Web suchen"}</Button>}
      <IconButton size="icon-sm" variant="outline" icon={<FolderOpen size={14} />} title="Eigener Ordner" tooltip="Ordner mit einer SKILL.md hinzufügen" disabled={busy} onClick={() => void chooseFolder()} />
    </form>
    <div className="studio-skill-list">
      {status === "loading" && <p className="studio-remark"><Spinner aria-hidden="true" />Skills werden geladen …</p>}
      {status === "failed" && error && <AiChatNotice message={error} onAction={() => void load()} />}
      <ul aria-label="Hinzugefügt">{shown.map((skill) => <StudioSkillItem key={skill.name} skill={skill} />)}</ul>
      {status === "ready" && !shown.length && !found && <p className="studio-skill-none">{words ? "Hinzugefügt hast du dazu keinen. „Im Web suchen“ schickt nur dein Suchwort an GitHub, englische Wörter finden mehr." : "Noch keine Skills. Such oben nach einem Thema oder füg einen Link von GitHub oder skills.sh ein. Vor dem Hinzufügen siehst du den ganzen Text."}</p>}
      {found && <StudioFoundSkills found={found} />}
    </div>
  </>;
}
