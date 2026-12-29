import { z } from "zod";
import { engineCall } from "../../lib/engine";
import { renderTemplateLabel } from "./render-template-label";
import type { DeliveryProfileData } from "../types/delivery-profiles";

export const DELIVERY_PROFILES_LIMIT=20;
export const DELIVERY_STORAGE_LIMIT=256_000;
export const deliveryNameSchema=z.string().trim().min(1).max(48).refine(name=>!/[\u0000-\u001f\u007f/\\]/.test(name)&&name!=="."&&name!=="..");
const moduleSchema=z.record(z.string(),z.json()).refine(module=>!["output","destination_root","name","path"].some(key=>key in module));
export const deliveryDataSchema=z.object({version:z.literal(1),modules:z.array(moduleSchema).min(1).max(8)}).strict();
export const deliveryLibrarySchema=z.object({version:z.literal(1),profiles:z.array(z.object({name:deliveryNameSchema,data:deliveryDataSchema}).strict()).max(DELIVERY_PROFILES_LIMIT)}).strict()
  .refine(library=>new Set(library.profiles.map(profile=>profile.name.toLowerCase())).size===library.profiles.length);
export const deliveryInspectionSchema=z.object({item:z.number().int().nonnegative(),revision:z.number().int().nonnegative(),prefsRevision:z.number().int().nonnegative(),profile:deliveryDataSchema,summaries:z.array(z.string().min(1).transform(renderTemplateLabel)).min(1).max(8)}).strict();

function canonical(value:unknown){
  return JSON.stringify(value,(_key,current:unknown)=>current&&typeof current==="object"&&!Array.isArray(current)?Object.fromEntries(Object.entries(current).sort(([a],[b])=>a.localeCompare(b))):current);
}

export async function inspectDeliveryProfile(item:number,profile?:DeliveryProfileData){
  try{
    const raw=await engineCall("renderQueue.deliveryProfile",profile?{item,profile}:{item});
    const result=deliveryInspectionSchema.safeParse(raw);
    if(!result.success)throw new Error("Lieferprofil-Antwort ist unvollständig oder ungültig.");
    if(result.data.item!==item||result.data.summaries.length!==result.data.profile.modules.length||(profile&&canonical(result.data.profile)!==canonical(profile)))throw new Error("Lieferprofil oder Ziel ist nicht mehr aktuell.");
    return result.data;
  }catch(cause){throw cause instanceof Error?cause:new Error(typeof cause==="string"&&cause.trim()?cause:"Lieferprofil konnte nicht geprüft werden.");}
}
