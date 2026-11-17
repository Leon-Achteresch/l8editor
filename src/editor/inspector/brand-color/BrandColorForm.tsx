import { useId } from "react";
import { ArrowRight } from "lucide-react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogFooter } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/error-message";
import { BrandSwatch } from "./BrandSwatch";
import { useBrandColor } from "./hooks/use-brand-color";
import { NEW_BRAND_ROLE, roleKey } from "./lib/brand-color";
import type { BrandColorFormProps } from "./types/brand-color";

export function BrandColorForm(props: BrandColorFormProps) {
  const { roles, selection, name, hex, choice, plan, disabled, pending, failure, select, changeName, changeHex, run } = useBrandColor(props);
  const nameId = useId();
  const hexId = useId();

  if (roles.isPending) return <p className="text-muted-foreground" role="status">Color Controls werden geladen …</p>;
  if (roles.isError) return <div className="grid justify-items-start gap-3">
    <p role="alert">{errorMessage(roles.error, "Color Controls konnten nicht geladen werden.")}</p>
    <Button size="sm" variant="outline" disabled={roles.isFetching} onClick={() => { void roles.refetch(); }}>Erneut laden</Button>
  </div>;

  return <>
    <p className="break-words text-xs text-muted-foreground">{roles.data.targetName}</p>
    <div className="grid gap-1.5 [&_[data-slot=select-trigger]]:w-full">
      <span className="text-xs font-medium" aria-hidden="true">Farbrolle</span>
      <StudioSelect aria-label="Farbrolle" value={selection} disabled={disabled} onValueChange={select} options={[
        { value: "", label: "Rolle wählen", disabled: true },
        ...roles.data.roles.map((role) => ({
          value: roleKey(role.id), label: <span className="flex min-w-0 items-center gap-2">
            <BrandSwatch color={role.color} /><span className="truncate">{role.name} · {role.layerName}</span>
          </span>,
        })),
        { value: NEW_BRAND_ROLE, label: "Neue Rolle anlegen …" },
      ]} />
    </div>
    {selection === NEW_BRAND_ROLE && <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
      <label htmlFor={nameId} className="grid gap-1.5 text-xs font-medium">
        Rollenname
        <Input id={nameId} value={name} disabled={disabled} onChange={(event) => changeName(event.target.value)} autoComplete="off" />
      </label>
      <label htmlFor={hexId} className="grid gap-1.5 text-xs font-medium">
        RGB-Hex
        <Input id={hexId} value={hex} disabled={disabled} onChange={(event) => changeHex(event.target.value)} placeholder="#RRGGBB" maxLength={7} className="font-mono" spellCheck={false} />
      </label>
      <p className="col-span-2 text-xs text-muted-foreground">Neues Color Control auf {props.context.layerName ?? "der Zielebene"}</p>
    </div>}
    {plan && <div role="status" className="grid gap-2 rounded-lg border border-border px-3 py-2.5">
      <p className="break-words text-xs font-medium">{plan.roleName} · {plan.roleLayerName}</p>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1 text-xs">
        <span className="grid gap-1"><span className="text-muted-foreground">Grundwert</span><BrandSwatch color={plan.before} /></span>
        <ArrowRight size={14} aria-hidden="true" className="mb-0.5 text-muted-foreground" />
        <span className="grid gap-1"><span className="text-muted-foreground">Gebundener Wert</span><BrandSwatch color={plan.after} /></span>
      </div>
    </div>}
    {failure && <p className="break-words text-xs text-destructive" role="alert">{failure}</p>}
    <DialogFooter>
      <Button size="sm" variant="outline" onClick={props.onClose} disabled={pending && Boolean(plan)}>Abbrechen</Button>
      <Button size="sm" disabled={disabled || !choice} onClick={() => { void run(); }}>
        {plan ? (pending ? "Verknüpft …" : "Verknüpfen") : (pending ? "Prüft …" : "Vorschau prüfen")}
      </Button>
    </DialogFooter>
  </>;
}
