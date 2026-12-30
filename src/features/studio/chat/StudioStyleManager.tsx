import { Plus, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { AiChatNotice } from "@/features/ai-chat/AiChatNotice";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { useStudioStore } from "../lib/studio-store";
import { useStudioStyles } from "../lib/studio-styles-store";
import type { StudioStyle } from "../types/studio-style";
import { formChanged, styleForm } from "./lib/style-form";
import { toggledStyle } from "./lib/toggled-style";
import { StudioStyleForm } from "./StudioStyleForm";
import { StudioStyleItem } from "./StudioStyleItem";
import type { StudioStyleManagerProps, StyleForm } from "./types/studio-styles";

export function StudioStyleManager({ open, onOpenChange }: StudioStyleManagerProps) {
  const { styles, status, error, load, save, remove } = useStudioStyles();
  const draft = useStudioStore((state) => state.draft);
  const change = useStudioStore((state) => state.changeDraft);
  const [form, setForm] = useState<StyleForm | null>(null);
  const [removed, setRemoved] = useState<StudioStyle | null>(null);
  const removeStyle = async (style: StudioStyle) => {
    try { await remove(style.id); setRemoved(style); }
    catch (cause) { toast.error(errorMessage(cause, "Der Stil konnte nicht gelöscht werden.")); }
  };
  const bringBack = async (style: StudioStyle) => {
    try { await save(style); setRemoved(null); }
    catch (cause) { toast.error(errorMessage(cause, "Der Stil konnte nicht zurückgeholt werden.")); }
  };
  const showOrHide = (next: boolean) => {
    if (!next) { setForm((current) => current && formChanged(current) ? current : null); setRemoved(null); }
    onOpenChange(next);
  };
  const groups = [{ title: "Eigene", list: styles.filter((style) => !style.builtin) }, { title: "Mitgeliefert", list: styles.filter((style) => style.builtin) }].filter(({ list }) => list.length > 0);
  return <Dialog open={open} onOpenChange={showOrHide}>
    <DialogContent className="studio-styles">
      <DialogTitle>{form === null ? "Stile" : form.style === null ? "Neuer Stil" : "Stil bearbeiten"}</DialogTitle>
      <DialogDescription>{form === null ? "Ein Klick hängt den Stil an deine Nachricht." : "Die KI hält sich an diese Regeln."}</DialogDescription>
      {form !== null ? <StudioStyleForm form={form} onChange={setForm} onSave={async (style) => { await save(style); setForm(null); }} onCancel={() => setForm(null)} /> : <>
        <div className="studio-styles-list">
          {status === "loading" && <p className="studio-remark"><Spinner aria-hidden="true" />Stile werden geladen …</p>}
          {status === "failed" && error && <AiChatNotice message={error} onAction={() => void load()} />}
          {groups.map(({ title, list }) => <section key={title} aria-label={title}><h3>{title}</h3><ul>{list.map((style) => <StudioStyleItem key={style.id} style={style} used={draft.styles.some((known) => known.id === style.id)}
            onUse={() => change(toggledStyle(draft, style))} onEdit={() => setForm(styleForm(style))} onRemove={() => void removeStyle(style)} />)}</ul></section>)}
        </div>
        <div role="status" className="studio-style-removed">{removed && <><span>„{removed.name}“ gelöscht.</span><Button size="sm" variant="ghost" onClick={() => void bringBack(removed)}><Undo2 aria-hidden="true" />Rückgängig</Button></>}</div>
        <footer><Button size="sm" variant="outline" onClick={() => setForm(styleForm(null))}><Plus aria-hidden="true" />Neuer Stil</Button><Button size="sm" onClick={() => showOrHide(false)}>Fertig</Button></footer>
      </>}
    </DialogContent>
  </Dialog>;
}
