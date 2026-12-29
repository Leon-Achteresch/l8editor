import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { GuideProfileApply } from "./GuideProfileApply";
import { useGuideProfiles } from "./hooks/use-guide-profiles";
import type { GuideProfilesProps } from "./types/guide-profiles";

export function GuideProfileLibrary(props: GuideProfilesProps) {
  const library = useGuideProfiles(props);
  const blocked = props.busy || library.pending || Boolean(library.stored.problem);
  return <div className="studio-form guide-profile-library">
    <p className="studio-note">Ziel: <strong>{props.target.name}</strong> · {props.target.width} × {props.target.height}</p>
    <label className="studio-field">Lokales Profil<StudioSelect aria-label="Schutzbereichsprofil" value={library.selected} disabled={blocked} onValueChange={library.select}
      options={[{ value: "", label: "Aktuelle Hilfslinien speichern" }, ...library.stored.profiles.map(profile => ({ value: profile.name, label: profile.name }))]} /></label>
    {!library.selected && <form className="studio-form" onSubmit={event => { event.preventDefault(); library.save(); }}>
      <label className="studio-field">Name<Input aria-label="Profilname" maxLength={48} value={library.name} onChange={event => library.setName(event.target.value)} disabled={blocked} /></label>
      <label className="studio-field">Plattform<Input aria-label="Plattform" maxLength={64} placeholder="z. B. Team-Kanal" value={library.platform} onChange={event => library.setPlatform(event.target.value)} disabled={blocked} /></label>
      <div className="studio-fields"><label className="studio-field">Beitragsart<StudioSelect aria-label="Beitragsart" value={library.usage} onValueChange={value => { if (value === "normal" || value === "ad") library.setUsage(value); }} disabled={blocked} options={[{ value: "normal", label: "Normalbeitrag" }, { value: "ad", label: "Werbung" }]} /></label>
        <label className="studio-field">Geprüft am<Input aria-label="Geprüft am" type="date" value={library.reviewedOn} onChange={event => library.setReviewedOn(event.target.value)} disabled={blocked} /></label></div>
      <Button type="submit" size="sm" variant="secondary" disabled={blocked || !library.data?.document.guides.length}>Aktuelle Hilfslinien lokal speichern</Button>
    </form>}
    {library.profile && <dl><dt>Plattform</dt><dd>{library.profile.platform}</dd><dt>Format</dt><dd>{library.profile.document.width} × {library.profile.document.height} · {library.profile.usage === "ad" ? "Werbung" : "Normalbeitrag"}</dd><dt>Geprüft am</dt><dd>{library.profile.reviewedOn}</dd></dl>}
    {library.inspection.isFetching && <p role="status" className="studio-note">Hilfslinien werden geprüft …</p>}
    {library.data && <p className="studio-note">{library.data.document.guides.length} Hilfslinien · Pixel / Prozent bleiben erhalten.</p>}
    {library.data && !library.data.document.guides.length && <p className="studio-note">Erst Hilfslinien über das Menü „Ansicht“ anlegen oder importieren.</p>}
    {library.selected && library.data && <GuideProfileApply key={JSON.stringify([library.profile, library.data])} count={library.data.document.guides.length} disabled={blocked} onApply={() => { void library.apply(); }} />}
    <p className="studio-note">Nur gleiches Pixelformat. Bestehende Hilfslinien bleiben erhalten. Prüfdatum ist eine eigene Angabe, keine Plattformfreigabe oder Schutzgarantie.</p>
    {library.message && <p role="status" className="studio-note">{library.message}</p>}
    {(library.stored.problem || library.error || library.inspection.error) && <p role="alert" className="studio-error">{library.stored.problem || library.error || library.inspection.error?.message}</p>}
  </div>;
}
