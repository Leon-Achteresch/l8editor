import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useStudioSkills } from "./lib/skills-store";
import { StudioSkillList } from "./StudioSkillList";
import { StudioSkillPreviewView } from "./StudioSkillPreviewView";
import "./studio-skills.css";

const WHAT_IT_IS = "Ein Skill ist eine Anleitung, die die KI mitliest. Er führt nichts aus und gibt ihr keine neuen Rechte.";

export function StudioSkillManager() {
  const { open, preview, setOpen } = useStudioSkills();
  const updates = preview?.files.some((file) => file.before !== null);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="studio-skills">
      <DialogTitle>{preview ? updates ? `„${preview.name}“ aktualisieren` : preview.name : "Skills"}</DialogTitle>
      <DialogDescription>{preview ? preview.description : WHAT_IT_IS}</DialogDescription>
      {preview ? <StudioSkillPreviewView key={preview.id} preview={preview} /> : <StudioSkillList />}
    </DialogContent>
  </Dialog>;
}
