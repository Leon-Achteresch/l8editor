import { Plus } from "lucide-react";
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
import { toggledStyle } from "./lib/toggled-style";
import { StudioStyleForm } from "./StudioStyleForm";
import { StudioStyleItem } from "./StudioStyleItem";
import type { StudioStyleManagerProps } from "./types/studio-styles";

export function StudioStyleManager({ open, onOpenChange }: StudioStyleManagerProps) {
  const { styles, status, error, load, save, remove } = useStudioStyles();
  const draft = useStudioStore((state) => state.draft);
  const change = useStudioStore((state) => state.changeDraft);
  const [editing, setEditing] = useState<StudioStyle | "new" | null>(null);
  const removeStyle = (style: StudioStyle) => remove(style.id).catch((cause: unknown) => toast.error(errorMessage(cause, "Der Stil konnte nicht gelöscht werden.")));
  const groups = [{ title: "Eigene", list: styles.filter((style) => !style.builtin) }, { title: "Mitgeliefert", list: styles.filter((style) => style.builtin) }].filter(({ list }) => list.length > 0);
  return <Dialog open={open} onOpenChange={(next) => { if (!next) setEditing(null); onOpenChange(next); }}>
    <DialogContent className="studio-styles">
      <DialogTitle>{editing === null ? "Stile" : editing === "new" ? "Neuer Stil" : "Stil bearbeiten"}</DialogTitle>
      <DialogDescription>{editing === null ? "Ein Klick hängt den Stil an deine Nachricht." : "Die KI hält sich an diese Regeln."}</DialogDescription>
      {editing !== null ? <StudioStyleForm style={editing === "new" ? null : editing} onSave={async (style) => { await save(style); setEditing(null); }} onCancel={() => setEditing(null)} /> : <>
        <div className="studio-styles-list">
          {status === "loading" && <p className="studio-note"><Spinner aria-hidden="true" />Stile werden geladen …</p>}
          {status === "failed" && error && <AiChatNotice message={error} onAction={() => void load()} />}
          {groups.map(({ title, list }) => <section key={title} aria-label={title}><h3>{title}</h3><ul>{list.map((style) => <StudioStyleItem key={style.id} style={style} used={draft.styles.some((known) => known.id === style.id)}
            onUse={() => change(toggledStyle(draft, style))} onEdit={() => setEditing(style)} onRemove={() => void removeStyle(style)} />)}</ul></section>)}
        </div>
        <footer><Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus aria-hidden="true" />Neuer Stil</Button><Button size="sm" onClick={() => onOpenChange(false)}>Fertig</Button></footer>
      </>}
    </DialogContent>
  </Dialog>;
}
