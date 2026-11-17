import { DELIVERY_STORAGE_LIMIT, deliveryLibrarySchema } from "./delivery-profiles";
import type { StoredDeliveryProfiles,DeliveryProfile } from "../types/delivery-profiles";

export const DELIVERY_PROFILES_KEY="l8editor:delivery-profiles";
export function readDeliveryProfiles():StoredDeliveryProfiles{
  try{
    const raw=localStorage.getItem(DELIVERY_PROFILES_KEY);
    if(raw===null)return {profiles:[],problem:null};
    if(raw.length>DELIVERY_STORAGE_LIMIT)throw new Error("limit");
    const result=deliveryLibrarySchema.safeParse(JSON.parse(raw));
    return result.success?{profiles:result.data.profiles,problem:null}:{profiles:[],problem:"Gespeicherte Lieferprofile sind beschädigt oder nicht kompatibel. Daten bleiben erhalten."};
  }catch{return {profiles:[],problem:"Lieferprofile konnten nicht gelesen werden. Daten bleiben erhalten."};}
}
export function writeDeliveryProfiles(profiles:DeliveryProfile[]){
  const raw=JSON.stringify(deliveryLibrarySchema.parse({version:1,profiles}));
  if(raw.length>DELIVERY_STORAGE_LIMIT)throw new Error("Lieferprofile sind zu groß.");
  localStorage.setItem(DELIVERY_PROFILES_KEY,raw);
}
