import { useState } from "react";
import { PanelsTopLeft, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LAYOUT_PROFILE_NAME_LIMIT } from "./lib/layout-profiles";
import type { LayoutProfilesPopoverProps } from "./types/layout-profiles";
import "./layout-profiles.css";

export function LayoutProfilesPopover({ controller }: LayoutProfilesPopoverProps) {
  const [name, setName] = useState("");
  const [selectedName, setSelectedName] = useState("");
  const selected = controller.profiles.find((profile) => profile.name === selectedName);
  return <Popover>
    <PopoverTrigger asChild><IconButton icon={<PanelsTopLeft size={15} />} title="Panelgrößen" tooltip="Benannte Größenprofile speichern und anwenden" /></PopoverTrigger>
    <PopoverContent align="end" collisionPadding={12} aria-label="Panelgrößenprofile">
      <div><strong>Panelgrößen</strong><p className="studio-note">Profile bleiben auf diesem Gerät.</p></div>
      <form className="studio-form" onSubmit={(event) => { event.preventDefault(); if (controller.saveProfile(name)) { setSelectedName(name.trim()); setName(""); } }}>
        <label className="studio-field">Name<Input aria-label="Profilname" maxLength={LAYOUT_PROFILE_NAME_LIMIT} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <Button type="submit" size="sm" variant="outline" disabled={!controller.available || Boolean(controller.problem) || !name.trim()}>Aktuelle Größen speichern</Button>
      </form>
      <label className="studio-field">Gespeichertes Profil<StudioSelect aria-label="Größenprofil" value={selected?.name ?? ""} disabled={Boolean(controller.problem) || !controller.profiles.length} onValueChange={setSelectedName} options={[
        { value: "", label: "Profil wählen", disabled: true }, ...controller.profiles.map((profile) => ({ value: profile.name, label: profile.name })),
      ]} /></label>
      <div className="layout-profile-actions">
        <Button size="sm" disabled={!controller.available || !selected} onClick={() => { if (selected) controller.applyProfile(selected.name); }}>Anwenden</Button>
        <IconButton icon={<Trash2 size={14} />} title="Profil löschen" tooltip="Gewähltes Größenprofil löschen" disabled={!selected} onClick={() => { if (selected && controller.deleteProfile(selected.name)) setSelectedName(""); }} />
      </div>
      {!controller.available && <p className="studio-note">In breiter Editoransicht verfügbar.</p>}
      {(controller.error || controller.problem) && <p role="alert" className="studio-error">{controller.error || controller.problem}</p>}
      {controller.problem && <Button variant="outline" size="sm" onClick={controller.resetProfiles}>Profilspeicher zurücksetzen</Button>}
    </PopoverContent>
  </Popover>;
}
