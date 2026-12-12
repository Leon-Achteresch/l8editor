import { FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { VariantsProNotice } from "./VariantsProNotice";
import { VariantsTable } from "./VariantsTable";
import { useVariants } from "./hooks/use-variants";
import { VARIANT_FORMATS } from "./lib/variant-formats";
import { variantIssueLabel } from "./lib/variant-issue-label";
import type { VariantsDialogProps } from "./types/variants";
import "../export/export.css";
import "./variants.css";

export function VariantsDialog(props: VariantsDialogProps) {
  const state = useVariants(props);
  const plan = state.plan;
  const ready = plan?.rows.filter(row => row.errors.length === 0).length ?? 0;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="export-dialog variants-dialog">
        <DialogHeader>
          <DialogTitle>Varianten aus CSV</DialogTitle>
          <DialogDescription>Je Zeile ein Renderauftrag. Spaltennamen entsprechen den Essential-Graphics-Feldern, die Spalte „id“ benennt die Datei.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); state.start(); }}>
          <fieldset disabled={state.pending} className="export-main-fields">
            <label className="export-field">
              Vorlage
              <StudioSelect aria-label="Vorlage" value={state.template} options={state.templateOptions} onValueChange={(id) => state.setTemplate(Number(id))} />
            </label>
            <label className="export-field">
              CSV-Datei
              <Input aria-label="CSV-Datei" type="file" accept=".csv,text/csv" onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void state.loadFile(file);
              }} />
            </label>
            <div className="export-destination">
              <label className="export-field">
                Zielordner
                <Input aria-label="Zielordner" value={state.folder} placeholder="Ordner auswählen …" onChange={(event) => state.setFolder(event.target.value)} />
              </label>
              <Button variant="outline" type="button" onClick={() => void state.chooseFolder()}>
                <FolderOpen size={16} aria-hidden="true" />
                Ordner wählen
              </Button>
            </div>
            <label className="export-field">
              Format
              <StudioSelect aria-label="Format" value={state.format} options={VARIANT_FORMATS} onValueChange={state.setFormat} />
            </label>
          </fieldset>
          {state.table && plan && <VariantsTable table={state.table} plan={plan} />}
          {plan && plan.problems.length > 0 && <p role="alert" className="export-error">{plan.problems.map(variantIssueLabel).join(" · ")}</p>}
          {plan && plan.columns.some(column => column.status === "unknown") && (
            <p className="variants-note">Ohne Feld, wird ignoriert: {plan.columns.filter(column => column.status === "unknown").map(column => column.name).join(", ")}</p>
          )}
          {state.warnings && (
            <label className="variants-confirm">
              <Checkbox checked={state.acceptWarnings} onCheckedChange={(value) => state.setAcceptWarnings(value === true)} />
              Warnungen geprüft, trotzdem einreihen
            </label>
          )}
          {state.locked && <VariantsProNotice />}
          <div className="export-footer">
            {(state.fileError ?? state.planError ?? state.queueError) && <p role="alert" className="export-error">{state.fileError ?? state.planError ?? state.queueError}</p>}
            <span>{plan ? `${ready} von ${plan.rows.length} bereit · höchstens ${plan.maxRows}` : "CSV wählen"}</span>
            <Button type="submit" disabled={!state.canQueue}>
              {state.pending ? "Wird eingereiht …" : plan?.rows.length === 1 ? "1 Auftrag einreihen" : `${plan?.rows.length ?? 0} Aufträge einreihen`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
