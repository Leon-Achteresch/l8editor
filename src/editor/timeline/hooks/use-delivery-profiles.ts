import { useEffect,useId,useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { deliveryNameSchema,DELIVERY_PROFILES_LIMIT,inspectDeliveryProfile } from "../lib/delivery-profiles";
import { DELIVERY_PROFILES_KEY,readDeliveryProfiles,writeDeliveryProfiles } from "../lib/delivery-profile-storage";
import type { DeliveryProfileLibraryProps } from "../types/delivery-profiles";

export function useDeliveryProfiles({target,revision,disabled,run}:DeliveryProfileLibraryProps){
  const scope=useId();
  const [stored,setStored]=useState(readDeliveryProfiles);
  const [selected,setSelected]=useState("");
  const [name,setName]=useState("");
  const [error,setError]=useState<string|null>(null);
  const selectedProfile=stored.profiles.find(profile=>profile.name===selected);
  const available=!disabled&&!stored.problem&&(!selected||Boolean(selectedProfile));
  useEffect(()=>{
    const reload=(event:StorageEvent)=>{if(event.key===DELIVERY_PROFILES_KEY||event.key===null)setStored(readDeliveryProfiles());};
    window.addEventListener("storage",reload);return()=>window.removeEventListener("storage",reload);
  },[]);
  const inspection=useQuery({queryKey:["delivery-profile",scope,target.id,revision,selected,selectedProfile?.data],queryFn:()=>inspectDeliveryProfile(target.id,selectedProfile?.data),
    enabled:available,retry:false,gcTime:0,refetchOnWindowFocus:false,placeholderData:undefined});
  const data=available&&!inspection.isFetching?inspection.data:undefined;
  return {stored,selected,name,setName,inspection,data,error:error||(selected&&!selectedProfile?"Das Lieferprofil ist nicht mehr vorhanden. Neu auswählen.":null),
    select:(value:string)=>{setError(null);setSelected(value);},
    save:()=>{
      if(!available||selected||!data)return;
      const parsed=deliveryNameSchema.safeParse(name);
      if(!parsed.success){setError("Namen mit 1–48 Zeichen ohne Pfadtrennzeichen eingeben.");return;}
      const current=readDeliveryProfiles();
      if(current.problem){setStored(current);setError(current.problem);return;}
      if(current.profiles.some(profile=>profile.name.toLowerCase()===parsed.data.toLowerCase())){setError("Dieser Profilname ist bereits vergeben.");return;}
      if(current.profiles.length>=DELIVERY_PROFILES_LIMIT){setError("Maximal 20 Lieferprofile möglich.");return;}
      try{
        const profiles=[...current.profiles,{name:parsed.data,data:data.profile}];writeDeliveryProfiles(profiles);setStored({profiles,problem:null});setError(null);setName("");setSelected(parsed.data);
      }catch{setError("Lieferprofil konnte nicht gespeichert werden. Der bisherige Stand bleibt erhalten.");}
    },
    apply:()=>{
      if(!available||!selectedProfile||!data)return;
      void run("renderQueue.applyDeliveryProfile",{item:target.id,expectedRevision:data.revision,expectedPrefsRevision:data.prefsRevision,profile:data.profile,confirmAppend:true});
    },
  };
}
