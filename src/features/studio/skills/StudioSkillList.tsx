import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, Search } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AiChatNotice } from "@/features/ai-chat/AiChatNotice";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { searchStudioSkills } from "./lib/skill-client";
import { isSkillLink, skillLink } from "./lib/skill-source";
import { useStudioSkills } from "./lib/skills-store";
import { StudioFoundSkills } from "./StudioFoundSkills";
import { StudioSkillItem } from "./StudioSkillItem";
import type { StudioFoundSkill } from "./types/studio-skill";

export function StudioSkillList() {
  const { skills, status, error, busy, load, look } = useStudioSkills();
  const [text, setText] = useState("");
  const [found, setFound] = useState<StudioFoundSkill[] | null>(null);
  const [searching, setSearching] = useState(false);
  const wanted = text.trim();
  const link = isSkillLink(wanted);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!wanted) return;
    if (link) { await look(skillLink(wanted)); return; }
    setSearching(true);
    try { setFound(await searchStudioSkills(wanted)); }
    catch (cause) { setFound(null); toast.error(errorMessage(cause, "Die Suche ging nicht. Füg stattdessen einen Link ein.")); }
    finally { setSearching(false); }
  };
  const chooseFolder = async () => {
    try {
      const folder = await open({ title: "Ordner mit SKILL.md wählen", directory: true, multiple: false });
      if (folder) await look(folder);
    } catch (cause) { toast.error(errorMessage(cause, "Die Ordnerauswahl ließ sich nicht öffnen.")); }
  };
  return <>
    <form className="studio-skill-search" onSubmit={(event) => void submit(event)}>
      <Input aria-label="Skill suchen oder Link einfügen" placeholder="Suchwort oder Link von GitHub oder skills.sh" value={text} onChange={(event) => { setText(event.target.value); setFound(null); }} />
      <Button type="submit" size="sm" disabled={!wanted || busy || searching}>{busy || searching ? <Spinner aria-hidden="true" /> : <Search aria-hidden="true" />}{link ? "Ansehen" : "Suchen"}</Button>
      <IconButton size="icon-sm" variant="outline" icon={<FolderOpen size={14} />} title="Eigener Ordner" tooltip="Ordner mit einer SKILL.md hinzufügen" disabled={busy} onClick={() => void chooseFolder()} />
    </form>
    <div className="studio-skill-list">
      {found && <StudioFoundSkills found={found} />}
      {status === "loading" && <p className="studio-remark"><Spinner aria-hidden="true" />Skills werden geladen …</p>}
      {status === "failed" && error && <AiChatNotice message={error} onAction={() => void load()} />}
      {skills.length > 0 && <section aria-label="Hinzugefügt">{found && <h3>Hinzugefügt</h3>}<ul>{skills.map((skill) => <StudioSkillItem key={skill.name} skill={skill} />)}</ul></section>}
      {status === "ready" && !skills.length && !found && <p className="studio-skill-none">Noch keine Skills. Such nach einem Thema wie „motion design“ oder füg einen Link ein. Erst dann baut l8editor eine Verbindung auf.</p>}
    </div>
  </>;
}
