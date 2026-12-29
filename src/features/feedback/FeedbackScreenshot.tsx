import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import type { FeedbackSectionProps } from "./types/feedback-form";

export function FeedbackScreenshot({ form: { screenshot, task, pending, namesUnknown, toggleScreenshot } }: FeedbackSectionProps) {
  const id = useId();
  const source = screenshot && `data:image/png;base64,${screenshot}`;
  return <div className="feedback-part" data-log={source ? true : undefined}>
    <Checkbox id={id} checked={Boolean(screenshot)} disabled={pending || namesUnknown || task !== null} onCheckedChange={toggleScreenshot} />
    <label htmlFor={id}>Bild der App</label>
    {task === "capture" ? <Spinner aria-label="Bild wird erstellt" /> : <span>Ohne Medien und Projekttexte</span>}
    {source && <Dialog>
      <DialogTrigger asChild><Button variant="outline" className="feedback-screenshot" aria-label="Bild groß ansehen"><img src={source} alt="" /></Button></DialogTrigger>
      <DialogContent size="lg" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Bild der App</DialogTitle></DialogHeader>
        <img className="feedback-screenshot-large" src={source} alt="So sieht das Bild in der Meldung aus" />
      </DialogContent>
    </Dialog>}
  </div>;
}
