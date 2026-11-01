import { useState } from "react";
import { Check, FolderOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExportAdvancedOptions } from "./ExportAdvancedOptions";
import { ExportProgress } from "./ExportProgress";
import { SPRING_PRESS } from "@/lib/ease";
import { useExport } from "./hooks/use-export";
import { EXPORT_FORMATS, exportPaths } from "./lib/export-settings";
import type { ExportDialogProps } from "./types/export";
import "./export.css";

export function ExportDialog(props: ExportDialogProps) {
  const state = useExport(props);
  const [allFormats, setAllFormats] = useState(false);
  const visibleFormats = allFormats
    ? EXPORT_FORMATS
    : EXPORT_FORMATS.filter((format) =>
        ["h264", "prores", "webm", "gif", "png", "wav"].includes(format.id),
      );
  const paths = exportPaths(state.folder, state.name, state.formats);
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <DialogTitle>Komposition exportieren</DialogTitle>
          <DialogDescription>
            Komposition, Ziel und Formate wählen. Ein Klick exportiert alle
            Varianten.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void state.start();
          }}
        >
          <fieldset disabled={state.disabled} className="export-main-fields">
            <label className="export-field">
              Komposition
              <StudioSelect
                aria-label="Export Komposition"
                value={state.selectedComp}
                disabled={state.disabled}
                options={state.compositions.map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
                onValueChange={(id) => state.selectComposition(Number(id))}
              />
            </label>
            <label className="export-field">
              Dateiname
              <Input
                aria-label="Export Dateiname"
                value={state.name}
                onChange={(event) => state.setName(event.target.value)}
              />
            </label>
            <div className="export-destination">
              <label className="export-field">
                Zielordner
                <Input
                  aria-label="Export Zielordner"
                  value={state.folder}
                  placeholder="Ordner auswählen …"
                  onChange={(event) => state.setFolder(event.target.value)}
                />
              </label>
              <Button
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
            <div className="export-formats">
              {visibleFormats.map((format) => (
                <Button
                  key={format.id}
                  variant={state.formats.includes(format.id) ? "secondary" : "outline"}
                  type="button"
                  aria-pressed={state.formats.includes(format.id)}
                  onClick={() =>
                    state.setFormats((current) =>
                      current.includes(format.id)
                        ? current.filter((id) => id !== format.id)
                        : [...current, format.id],
                    )
                  }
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
              className="export-more-formats"
              variant="ghost"
              type="button"
              aria-expanded={allFormats}
              onClick={() => setAllFormats(!allFormats)}
            >
              {allFormats ? "Weniger Formate" : "Alle 14 Formate anzeigen"}
            </Button>
          </fieldset>
          <MotionDisclosure title="Erweiterte Optionen">
            <ExportAdvancedOptions
              options={state.options}
              onChange={state.setOptions}
              disabled={state.disabled}
            />
          </MotionDisclosure>
          {state.folder.trim() && (
            <div className="export-file-preview" aria-label="Ausgabedateien">
              {paths.map((format) => (
                <p key={format.id} title={format.path}>
                  {format.path}
                </p>
              ))}
              <span>
                Vorhandene Ausgabedateien werden ersetzt. Quelldateien sind
                geschützt.
              </span>
            </div>
          )}
          {state.validation && (
            <p role="alert" className="export-error">
              {state.validation}
            </p>
          )}
          {state.error && (
            <p role="alert" className="export-error">
              {props.engineError ?? state.error}
            </p>
          )}
          {state.queue.isError && (
            <p role="alert">
              Renderstatus nicht verfügbar.{" "}
              <Button
                variant="outline"
                type="button"
                onClick={() => void state.queue.refetch()}
              >
                Erneut laden
              </Button>
            </p>
          )}
          {state.queue.data && (
            <ExportProgress queue={state.queue.data} execute={props.execute} />
          )}
          <div className="export-footer">
            <span>Standard: gesamte Komposition, Originalauflösung</span>
            <Button
              type="submit"
              disabled={
                state.disabled ||
                Boolean(state.validation) ||
                !state.folder.trim() ||
                !state.compositions.some(
                  (item) => item.id === state.selectedComp,
                ) ||
                state.queue.isPending ||
                state.queue.isError
              }
            >
              {state.pending
                ? "Export startet …"
                : `${state.formats.length > 1 ? `${state.formats.length} Formate` : "Komposition"} exportieren`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
