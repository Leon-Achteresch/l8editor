import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useStudioSkills } from "./lib/skills-store";
import { StudioSkillChoices } from "./StudioSkillChoices";
import { StudioSkillList } from "./StudioSkillList";
import { StudioSkillPreviewView } from "./StudioSkillPreviewView";
import "./studio-skills.css";

const WHAT_IT_IS = "Ein Skill ist eine Anleitung, die die KI mitliest. Er führt nichts aus und gibt ihr keine neuen Rechte.";

export function StudioSkillManager() {
  const { open, preview, choices, more, setOpen } = useStudioSkills();
  const choosing = choices.length > 0;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="studio-skills">
      <DialogTitle>{preview ? preview.installed ? `„${preview.name}“ aktualisieren` : preview.name : choosing ? "Welchen Skill?" : "Skills"}</DialogTitle>
      <DialogDescription>{preview ? preview.description : choosing ? `In dieser Quelle liegen ${choices.length + more} Skills.` : WHAT_IT_IS}</DialogDescription>
      {preview ? <StudioSkillPreviewView key={preview.id} preview={preview} /> : choosing ? <StudioSkillChoices /> : <StudioSkillList />}
    </DialogContent>
  </Dialog>;
}
