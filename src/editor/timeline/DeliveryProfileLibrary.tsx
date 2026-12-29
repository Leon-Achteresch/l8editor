import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { DeliveryProfileApply } from "./DeliveryProfileApply";
import { useDeliveryProfiles } from "./hooks/use-delivery-profiles";
import type { DeliveryProfileLibraryProps } from "./types/delivery-profiles";

export function DeliveryProfileLibrary(props:DeliveryProfileLibraryProps){
  const library=useDeliveryProfiles(props);
  return <div className="delivery-profile-library">
    <p className="studio-note">Ziel: {props.target.name}. Profile enthalten nur Moduloptionen, keine Ausgabepfade. Vorhandene Module bleiben erhalten.</p>
    <StudioSelect aria-label="Lieferprofil" value={library.selected} disabled={props.disabled||Boolean(library.stored.problem)} onValueChange={library.select} options={[{value:"",label:"Aktuelle Module speichern"},...library.stored.profiles.map(profile=>({value:profile.name,label:profile.name}))]}/>
    {!library.selected&&<div className="delivery-profile-save"><Input aria-label="Name des Lieferprofils" placeholder="Profilname" value={library.name} onChange={event=>library.setName(event.target.value)} disabled={props.disabled||Boolean(library.stored.problem)}/><Button variant="secondary" size="sm" disabled={props.disabled||!library.data||!library.name.trim()} onClick={library.save}>Lokal speichern</Button></div>}
    {library.inspection.isFetching&&<p role="status" className="studio-note">Moduloptionen werden geprüft …</p>}
    {library.data&&<ul>{library.data.summaries.map((summary,index)=><li key={index}>{index+1}. {summary}</li>)}</ul>}
    {library.selected&&library.data&&<DeliveryProfileApply key={`${library.selected}:${JSON.stringify(library.data)}`} inspection={library.data} onApply={library.apply}/>}
    {(library.stored.problem||library.error||library.inspection.error)&&<p role="alert" className="studio-error">{library.stored.problem||library.error||library.inspection.error?.message}</p>}
  </div>;
}
