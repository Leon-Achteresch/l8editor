import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import { errorMessage } from "@/lib/error-message";
import type { LoopSource,LoopTarget } from "../types/loop-setup";

const id=z.number().int().nonnegative().safe();
const seconds=z.number().finite().min(-86400).max(86400);
const period=z.number().finite().min(0.001).max(86400);
function tickNumber(value:string) {
  if(value.length>18 || !/^-?(?:0|[1-9]\d*)$/u.test(value))return null;
  const n=BigInt(value);return n>=-21946982400000000n && n<=21946982400000000n?n:null;
}
const tick=z.string().refine(value=>tickNumber(value)!==null);
const target=z.object({comp:id,layer:id,prop:id}).strict();
const settings=z.object({periodSeconds:period,offsetSeconds:seconds}).strict();
const numericValue=z.discriminatedUnion("t",[
  z.object({t:z.literal("Scalar"),v:z.number().finite()}).strict(),
  z.object({t:z.literal("Vec2"),v:z.tuple([z.number().finite(),z.number().finite()])}).strict(),
  z.object({t:z.literal("Vec3"),v:z.tuple([z.number().finite(),z.number().finite(),z.number().finite()])}).strict(),
]);
const valueJson=z.string().refine(value=>{if(value.length>1024)return false;try{return numericValue.safeParse(JSON.parse(value)).success;}catch{return false;}});
export const loopSourceSchema=z.object({
  target,revision:id,path:z.enum(["transform/opacity","transform/rotation","transform/position","transform/scale"]),compName:z.string(),layerName:z.string(),propertyName:z.string(),
  propertyJson:z.string().min(1).max(256000),expressionBefore:z.string().nullable(),previousSettings:settings.nullable(),
  startTick:tick,stretch:z.number().finite().min(0.01).max(10000),threeD:z.boolean(),selection:z.array(tick).min(2).max(128),
  keys:z.array(z.object({layerTick:tick,compTick:tick,layerSeconds:seconds,compSeconds:seconds,selected:z.boolean(),valueJson}).strict()).min(2).max(128),
  rangeStart:seconds,rangeEnd:seconds,rangeDuration:period,
}).strict().superRefine((s,ctx)=>{
  const fail=()=>ctx.addIssue({code:"custom",message:"Widersprüchlicher Keyframe-Bereich."});
  const selected=s.keys.filter(k=>k.selected);
  if(selected.length!==s.selection.length || JSON.stringify(selected.map(k=>k.layerTick))!==JSON.stringify(s.selection)
    || new Set(s.selection).size!==s.selection.length || s.keys.some((k,i)=>i>0 && (tickNumber(k.layerTick)??0n)<=(tickNumber(s.keys[i-1]?.layerTick ?? "0")??0n))
    || selected[0]?.compSeconds!==s.rangeStart || selected.at(-1)?.compSeconds!==s.rangeEnd || s.rangeEnd<=s.rangeStart
    || s.keys.filter(k=>k.compSeconds>=s.rangeStart && k.compSeconds<=s.rangeEnd).length!==selected.length
    || (s.expressionBefore===null)!==(s.previousSettings===null))fail();
});
const config=z.object({firstLayerTick:tick,lastLayerTick:tick,startCompTick:tick,endCompTick:tick,periodTick:tick,offsetTick:tick}).strict();
export const loopPlanSchema=z.object({
  source:loopSourceSchema,settings,config,expression:z.string().min(1),changed:z.boolean(),
  samples:z.array(z.object({compSeconds:z.number().finite(),sourceCompSeconds:seconds,valueJson}).strict()).length(6),
}).strict().superRefine((p,ctx)=>{
  const selected=p.source.keys.filter(k=>k.selected);
  if(p.config.firstLayerTick!==selected[0]?.layerTick || p.config.lastLayerTick!==selected.at(-1)?.layerTick
    || p.config.startCompTick!==selected[0]?.compTick || p.config.endCompTick!==selected.at(-1)?.compTick
    || (tickNumber(p.config.periodTick)??0n)<=0n || p.changed!==(p.source.expressionBefore!==p.expression)
    || p.samples.some(s=>s.sourceCompSeconds<p.source.rangeStart || s.sourceCompSeconds>p.source.rangeEnd))
    ctx.addIssue({code:"custom",message:"Widersprüchlicher Loopplan."});
});
export function loopValue(value:string) {const parsed=numericValue.parse(JSON.parse(value));return Array.isArray(parsed.v)?parsed.v.join(" · "):String(parsed.v);}
export async function readLoopSource(selected:LoopTarget,times:number[]) {
  try {
    const parsed=loopSourceSchema.safeParse(await engineCall("keys.loopSource",selected));
    if(!parsed.success)throw new Error("Keyframe-Bereich ist unvollständig oder ungültig.");
    const s=parsed.data;
    if(JSON.stringify(s.target)!==JSON.stringify(selected) || JSON.stringify(s.keys.filter(k=>k.selected).map(k=>k.layerSeconds))!==JSON.stringify([...times].sort((a,b)=>a-b)))throw new Error("Keyframe-Bereich gehört zu einer anderen Auswahl.");
    return s;
  }catch(cause){throw new Error(errorMessage(cause,"Keyframe-Bereich konnte nicht gelesen werden."));}
}
export async function readLoopPlan(source:LoopSource,periodSeconds:number,offsetSeconds:number) {
  try {
    const parsed=loopPlanSchema.safeParse(await engineCall("keys.loopPlan",{target:source.target,periodSeconds,offsetSeconds,expectedSource:source}));
    if(!parsed.success)throw new Error("Loopplan ist unvollständig oder ungültig.");
    const p=parsed.data;
    if(JSON.stringify(p.source)!==JSON.stringify(source) || Math.abs(p.settings.periodSeconds-periodSeconds)>1e-9 || Math.abs(p.settings.offsetSeconds-offsetSeconds)>1e-9)throw new Error("Loopplan gehört zu einer anderen Auswahl oder Zeitangabe.");
    return p;
  }catch(cause){throw new Error(errorMessage(cause,"Loopplan konnte nicht gelesen werden."));}
}
