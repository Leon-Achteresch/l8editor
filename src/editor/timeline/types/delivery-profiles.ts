import type { z } from "zod";
import type { deliveryDataSchema,deliveryInspectionSchema } from "../lib/delivery-profiles";

export type DeliveryProfileData=z.infer<typeof deliveryDataSchema>;
export type DeliveryInspection=z.infer<typeof deliveryInspectionSchema>;
export interface DeliveryProfile {name:string;data:DeliveryProfileData}
export interface StoredDeliveryProfiles {profiles:DeliveryProfile[];problem:string|null}
export interface DeliveryTarget {id:number;name:string}
export interface DeliveryProfilesProps {
  target:DeliveryTarget|undefined;
  revision:number;
  disabled:boolean;
  run:(command:string,params:Record<string,unknown>)=>Promise<boolean>;
}
export interface DeliveryProfileLibraryProps extends Omit<DeliveryProfilesProps,"target">{target:DeliveryTarget}
export interface DeliveryProfileApplyProps {inspection:DeliveryInspection;onApply:()=>void}
