import { Check, Plus } from "lucide-react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { AddonFields } from "./AddonFields";
import { AddonPreview } from "./AddonPreview";
import { useAddonForm } from "./hooks/use-addon-form";
import { useAddonPreview } from "./hooks/use-addon-preview";
import { formatFields, isFieldShown } from "./lib/addon-fields";
import { overrunLabel, placeSummary } from "./lib/addon-messages";
import { shownTime } from "./lib/shown-time";
import type { AddonFormProps } from "./types/addons";

export function AddonForm(props: AddonFormProps) {
  const { addon, target, state, items, busy, start, engineError, execute } = props;
  const form = useAddonForm(props);
  const preview = useAddonPreview({ target, values: form.values });
  const disabled = busy || form.pending;
  const inVideo = form.values.format === "fit";
  const rules = { placed: state.placed, fits: form.isNew ? start.comp !== null : inVideo };
  const shown = formatFields(addon.fields, rules).filter((field) => isFieldShown(field, form.values));
  const outer = form.isNew ? start.comp : state.comp;
  const fields = { values: form.values, items: items.filter((item) => item.id !== outer), disabled, onChange: form.change, onImport: () => { void execute("file.import", { addToComp: false }); } };
  const problem = form.failed ? engineError ?? "Das hat nicht geklappt. Bitte noch einmal versuchen." : null;
  return <form className="studio-form addon-form" aria-busy={form.pending} onSubmit={(event) => { event.preventDefault(); void form.apply(shownTime(target, inVideo, preview.plan)); }}>
    <div className="addon-form-fields">
      <AddonFields {...fields} fields={shown.filter((field) => !field.more)} />
      <MotionDisclosure title="Weitere Optionen" lazy><AddonFields {...fields} fields={shown.filter((field) => field.more)} /></MotionDisclosure>
      {state.edited && <p role="status" className="studio-note">Du hast Ebenen dieses Add-ons von Hand geändert. Beim Übernehmen werden sie neu gebaut.</p>}
    </div>
    <AddonPreview name={addon.name} preview={preview} />
    <DialogFooter>
      {problem && <p role="alert" className="studio-error">{problem}</p>}
      {preview.plan && preview.plan.over > 0 && form.missing.length === 0
        ? <label className="studio-confirm addon-extend"><Checkbox checked={form.extend} disabled={disabled} onCheckedChange={(value) => form.setExtend(value === true)} />{overrunLabel(preview.plan.over)}</label>
        : <span className="studio-note">{form.missing.length > 0 ? `Es fehlt noch: ${form.missing.join(", ")}.` : preview.plan && placeSummary(preview.plan, inVideo)}</span>}
      <Button type="submit" disabled={disabled || form.missing.length > 0}>
        {form.isNew ? <Plus size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
        {form.pending ? "Moment …" : form.isNew ? inVideo ? "Einfügen" : "Video erstellen" : "Übernehmen"}
      </Button>
    </DialogFooter>
  </form>;
}
