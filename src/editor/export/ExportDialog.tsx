import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { useId, useRef, useState } from "react";
import { Check, FolderOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { EditorErrorNotice } from "../shell/EditorErrorNotice";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExportAdvancedOptions } from "./ExportAdvancedOptions";
import { ExportMoreCompositions } from "./ExportMoreCompositions";
import { ExportProgress } from "./ExportProgress";
import { SPRING_PRESS } from "@/lib/ease";
import { useExport } from "./hooks/use-export";
import { EXPORT_FORMATS } from "./lib/export-settings";
import { exportScopeSummary } from "./lib/export-scope-summary";
import { EXPORT_PRESETS, OWN_EXPORT_SETTINGS } from "./lib/export-presets";
import type { CompositionExportDialogProps } from "./types/export";
import "./export.css";

const COMMON_FORMATS = new Set(["h264", "prores", "webm", "gif", "png", "wav"]);

export function ExportDialog(props: CompositionExportDialogProps) {
  const state = useExport(props);
  const queue = state.queue.isError ? undefined : state.queue.data;
  const showDraftErrors = !queue?.rendering;
  const [allFormats, setAllFormats] = useState(false);
  const formatsId = useId();
  const formatsToggle = useRef<HTMLButtonElement>(null);
  const visibleFormats = allFormats
    ? EXPORT_FORMATS
    : EXPORT_FORMATS.filter((format) => COMMON_FORMATS.has(format.id) || state.formats.includes(format.id));
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent size="lg" className="export-dialog">
        <DialogHeader>
          <DialogTitle>Komposition exportieren</DialogTitle>
          <DialogDescription>
            Plattform oder Formate wählen. Ein Klick exportiert alles
            nacheinander.
          </DialogDescription>
        </DialogHeader>
        <form
          className="studio-form"
          onSubmit={(event) => {
            event.preventDefault();
            void state.start();
          }}
        >
          <fieldset disabled={state.disabled} className="studio-fields">
            <label className="studio-field">
              Komposition
              <StudioSelect
                aria-label="Export Komposition"
                value={state.selectedComp}
                disabled={state.disabled}
                options={state.compositionOptions}
                onValueChange={(id) => state.selectComposition(Number(id))}
              />
            </label>
            <label className="studio-field">
              Dateiname
              <Input
                aria-label="Export Dateiname"
                value={state.name}
                onChange={(event) => state.setName(event.target.value)}
              />
            </label>
            <label className="studio-field" data-wide>
              Vorlage
              <StudioSelect
                aria-label="Export Vorlage"
                value={state.preset}
                disabled={state.disabled}
                options={[{ value: OWN_EXPORT_SETTINGS, label: "Eigene Einstellungen" }, ...EXPORT_PRESETS.map((preset) => ({ value: preset.id, label: preset.label }))]}
                onValueChange={state.choosePreset}
              />
            </label>
            {state.formatHint && <p className="studio-note">{state.formatHint}</p>}
            <div className="studio-field-row">
              <label className="studio-field">
                Zielordner
                <Input
                  aria-label="Export Zielordner"
                  value={state.folder}
                  placeholder="Ordner auswählen …"
                  onChange={(event) => state.setFolder(event.target.value)}
                />
              </label>
              <Button
                {...guideAnchor("export.folder")}
                variant="outline"
                type="button"
                onClick={() => void state.chooseFolder()}
              >
                <FolderOpen size={16} aria-hidden="true" />
                Ordner wählen
              </Button>
            </div>
          </fieldset>
          <fieldset
            className="export-format-fieldset"
            disabled={state.disabled}
          >
            <legend>
              Formate <span>Mehrere gleichzeitig möglich</span>
            </legend>
            <div id={formatsId} className="export-formats" {...guideAnchor("export.format")}>
              {visibleFormats.map((format) => (
                <Button
                  key={format.id}
                  variant={state.formats.includes(format.id) ? "secondary" : "outline"}
                  type="button"
                  aria-pressed={state.formats.includes(format.id)}
                  onClick={(event) => {
                    if (!allFormats && !COMMON_FORMATS.has(format.id) && event.currentTarget === document.activeElement) {
                      formatsToggle.current?.focus();
                    }
                    state.setFormats((current) =>
                      current.includes(format.id)
                        ? current.filter((id) => id !== format.id)
                        : [...current, format.id],
                    );
                  }}
                >
                  <span className="export-format-check" aria-hidden="true">
                    <AnimatePresence initial={false}>
                      {state.formats.includes(format.id) && (
                        <motion.span
                          key="check"
                          initial={{ opacity: 0, scale: 0.4 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.1 } }}
                          transition={SPRING_PRESS}
                        >
                          <Check size={11} strokeWidth={2.5} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </span>
                  <span>
                    <strong>{format.label}</strong>
                    <small>{format.hint}</small>
                  </span>
                </Button>
              ))}
            </div>
            <Button
              ref={formatsToggle}
              className="export-more-formats"
              variant="ghost"
              type="button"
              aria-expanded={allFormats}
              aria-controls={formatsId}
              onClick={() => setAllFormats(!allFormats)}
            >
              {allFormats ? "Weniger Formate" : `Alle ${EXPORT_FORMATS.length} Formate anzeigen`}
            </Button>
          </fieldset>
          {state.moreCompositions.length > 0 && <MotionDisclosure title={state.extraComps.length ? `Weitere Kompositionen · ${state.extraComps.length}` : "Weitere Kompositionen"}>
            <ExportMoreCompositions choices={state.moreCompositions} chosen={state.extraComps} disabled={state.disabled} onChange={state.setExtraComps} />
          </MotionDisclosure>}
          <MotionDisclosure title="Erweiterte Optionen">
            <ExportAdvancedOptions
              options={state.options}
              onChange={state.setOptions}
              disabled={state.disabled}
            />
          </MotionDisclosure>
          {state.folder.trim() && (
            <div className="export-file-preview" aria-label="Ausgabedateien">
              {state.paths.map((format) => (
                <p key={format.path} title={format.path}>
                  {format.path}
                </p>
              ))}
              <span>
                Vorhandene Ausgabedateien werden ersetzt. Quelldateien sind
                geschützt.
              </span>
            </div>
          )}
          <DialogFooter>
            {showDraftErrors && state.validation && <p role="alert" className="studio-error">{state.validation}</p>}
            {showDraftErrors && state.error && <div className="studio-error"><EditorErrorNotice error={props.engineError ?? state.error} onReport={() => props.onOpenChange(false)} /></div>}
            {state.queue.isError && <p role="alert" className="studio-error">Renderstatus nicht verfügbar. <Button variant="outline" type="button" onClick={() => void state.queue.refetch()}>Erneut laden</Button></p>}
            {queue && (queue.rendering || (!state.error && !state.validation)) && <ExportProgress queue={queue} execute={props.execute} onReport={() => props.onOpenChange(false)} />}
            <span className="studio-note">{exportScopeSummary(state.options)}</span>
            <Button
              {...guideAnchor("export.start")}
              type="submit"
              disabled={!state.canStart}
            >
              {state.pending
                ? "Export startet …"
                : state.exportCount > 1
                  ? `${state.paths.length} Dateien exportieren`
                  : `${state.formats.length > 1 ? `${state.formats.length} Formate` : "Komposition"} exportieren`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
