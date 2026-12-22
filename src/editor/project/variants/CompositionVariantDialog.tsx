import { Button } from "@/components/ui/button";
import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCompositionVariant } from "./hooks/use-composition-variant";
import type { CompositionVariantDialogProps } from "./types/composition-variant";
import "./composition-variant.css";

export function CompositionVariantDialog(props: CompositionVariantDialogProps) {
  const state = useCompositionVariant(props);
  const copiesLabel = useId();
  const { tree, selected, disabled } = state;
  return <Dialog open onOpenChange={open => { if (!open && !state.pending) props.onClose(); }}>
    <DialogContent className="composition-variant-dialog" showCloseButton={!state.pending}>
      <DialogHeader>
        <DialogTitle>Variante erstellen</DialogTitle>
        <DialogDescription>Eigene Unterkompositionen wählen. Andere Quellen bleiben geteilt; Expressions bleiben wörtlich erhalten.</DialogDescription>
      </DialogHeader>
      <form className="studio-form" onSubmit={event => { event.preventDefault(); void state.apply(); }}>
        <p className="studio-note">Hauptkopie: <strong>{props.name}</strong></p>
        {state.query.isPending && <p role="status" className="studio-note">Quellen werden gelesen …</p>}
        {state.query.isError && <div role="alert" className="studio-error studio-actions"><p>{state.query.error.message}</p><Button size="sm" variant="outline" disabled={state.query.isFetching || props.busy} onClick={() => void state.query.refetch()}>Erneut lesen</Button></div>}
        {tree && <>
          <fieldset disabled={disabled} aria-labelledby={copiesLabel}>
            <legend><span className="composition-variant-selection">
              <span id={copiesLabel}>Eigene Kopien</span>
              {tree.nodes.length > 2 && <Button variant="ghost" size="xs" disabled={disabled} onClick={state.toggleAll}>
                {state.allSelected ? "Auswahl leeren" : "Alle auswählen"}
              </Button>}
            </span></legend>
            <div className="composition-variant-list">{tree.nodes.filter(node => node.id !== tree.root).map(node => {
              const parents = tree.nodes.filter(parent => parent.children.includes(node.id));
              const available = parents.some(parent => parent.id === tree.root || selected.includes(parent.id));
              return <label key={node.id}>
                <Checkbox checked={selected.includes(node.id)} disabled={!available} onCheckedChange={checked => state.toggle(node.id, checked === true)} aria-label={`${node.name} kopieren`} />
                <span><strong>{node.name}</strong><small>In: {parents.map(parent => parent.name).join(", ")}</small></span>
              </label>;
            })}</div>
            {tree.nodes.length === 1 && <p className="studio-note">Keine Unterkompositionen.</p>}
          </fieldset>
          <p className="studio-note">{selected.length + 1} Kopie{selected.length ? "n" : ""}. Namen werden nummeriert; Projektordner bleiben erhalten.</p>
          <label className="studio-confirm composition-variant-confirm"><Checkbox checked={state.confirmed} disabled={disabled} onCheckedChange={checked => state.setConfirmed(checked === true)} />Auswahl als Variante kopieren</label>
        </>}
        {state.error && <p role="alert" className="studio-error">{state.error}</p>}
        <DialogFooter><Button variant="outline" disabled={state.pending} onClick={props.onClose}>Abbrechen</Button><Button type="submit" disabled={disabled || !tree || !state.confirmed}>{state.pending ? "Wird kopiert …" : "Variante erstellen"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
