import { z } from "zod";
import type { GradientDraft, GradientSampleStop } from "../types/gradient-input";

const GRADIENT_PREVIEW_SEGMENTS = 32;
const PERCENT_DECIMALS = 5;
const ENGINE_COLOR_PRECISION = 7;

const draftNumber = z.union([z.number().finite(), z.literal("")]);
const rgbaDraft = z.tuple([draftNumber, draftNumber, draftNumber, draftNumber]);
const gradientDraftSchema = z.object({ colors: z.array(z.tuple([draftNumber, rgbaDraft])), opacities: z.array(z.tuple([draftNumber, draftNumber])) }).passthrough();
const unit = z.number().finite().min(0).max(1);
const gradientSchema = z.object({ colors: z.array(z.tuple([unit, z.tuple([z.number().finite(), z.number().finite(), z.number().finite(), unit])])), opacities: z.array(z.tuple([unit, unit])) }).passthrough();

export function readGradientDraft(draft: string) {
  try {
    const raw: unknown = JSON.parse(draft);
    const envelope = z.object({ t: z.literal("Gradient"), v: z.unknown() }).passthrough().safeParse(raw);
    const result = gradientDraftSchema.safeParse(envelope.success ? envelope.data.v : raw);
    return result.success ? { gradient: result.data, envelope: envelope.success ? envelope.data : null } : null;
  } catch { return null; }
}

export function changeGradientDraft(draft: string, change: (gradient: GradientDraft) => GradientDraft) {
  const parsed = readGradientDraft(draft);
  if (!parsed) return draft;
  const gradient = change(parsed.gradient);
  return JSON.stringify(parsed.envelope ? { ...parsed.envelope, v: gradient } : { t: "Gradient", v: gradient });
}

export function parseGradientDraft(draft: string) {
  const parsed = readGradientDraft(draft);
  if (!parsed) { const value: unknown = JSON.parse(draft); return value; }
  const value = gradientSchema.parse(parsed.gradient);
  // Native tagged values retain per-color alpha instead of the shorthand's alpha conversion.
  return { ...parsed.envelope, t: "Gradient", v: { ...value, colors: [...value.colors].sort((a,b)=>a[0]-b[0]), opacities: [...value.opacities].sort((a,b)=>a[0]-b[0]) } };
}

export function gradientColorHex(color: GradientDraft["colors"][number][1]) {
  return `#${color.slice(0, 3).map(value => Math.round(Math.max(0, Math.min(1, Number(value))) * 255).toString(16).padStart(2, "0")).join("")}`;
}

export function gradientColorFromHex(hex: string): [number, number, number] {
  return [Number.parseInt(hex.slice(1,3),16)/255, Number.parseInt(hex.slice(3,5),16)/255, Number.parseInt(hex.slice(5,7),16)/255];
}

export function gradientPreview(gradient: GradientDraft) {
  const colors = gradient.colors.filter(stop=>stop[0]!=="" && stop[1].every(value=>value!=="")).sort((a,b)=>Number(a[0])-Number(b[0]));
  const opacities = gradient.opacities.filter(stop=>stop.every(value=>value!=="")).sort((a,b)=>Number(a[0])-Number(b[0]));
  const samples=Array.from({length:GRADIENT_PREVIEW_SEGMENTS+1},(_,i)=>{
    const t=i/GRADIENT_PREVIEW_SEGMENTS, c=sampleGradientStops(colors,t,[1,1,1,1]), opacity=sampleGradientStops(opacities.map(([p,a])=>[p,[a]]),t,[1])[0]??1;
    return `rgba(${c.slice(0,3).map(value=>Math.round(Math.max(0,Math.min(1,value))*255)).join(",")},${Math.max(0,Math.min(1,(c[3]??1)*opacity))}) ${t*100}%`;
  });
  return `linear-gradient(to right,${samples.join(",")})`;
}

export function gradientPercent(value: number | "") {
  return value === "" ? "" : Number((value * 100).toFixed(PERCENT_DECIMALS));
}

export function sampleGradientStops(stops: GradientSampleStop[], t: number, fallback: number[]) {
  if (!stops.length) return fallback;
  const after = stops.findIndex(stop=>Number(stop[0])>=t);
  if (after<=0) return (stops[after===0?0:stops.length-1]?.[1]??fallback).map(Number);
  const a=stops[after-1], b=stops[after];
  if (!a || !b) return fallback;
  const fraction=(t-Number(a[0]))/Math.max(Number(b[0])-Number(a[0]),1e-12);
  return a[1].map((value,i)=>Number(value)+(Number(b[1][i])-Number(value))*fraction);
}

function nextStopPosition(positions: (number | "")[]) {
  const sorted = [0, ...positions.filter((value): value is number => typeof value === "number" && value >= 0 && value <= 1), 1].sort((a,b)=>a-b);
  let position = .5, largestGap = -1;
  for (let index=1; index<sorted.length; index++) {
    const left=sorted[index-1]??0, right=sorted[index]??1;
    if (right-left>largestGap) { largestGap=right-left; position=(left+right)/2; }
  }
  return position;
}

export function insertGradientColor(gradient: GradientDraft): GradientDraft {
  const position=nextStopPosition(gradient.colors.map(stop=>stop[0]));
  const color=sampleGradientStops([...gradient.colors].sort((a,b)=>Number(a[0])-Number(b[0])),position,[1,1,1,1]);
  return {...gradient, colors:[...gradient.colors,[position,[color[0]??1,color[1]??1,color[2]??1,color[3]??1]]]};
}

export function insertGradientOpacity(gradient: GradientDraft): GradientDraft {
  const position=nextStopPosition(gradient.opacities.map(stop=>stop[0]));
  const alpha=sampleGradientStops([...gradient.opacities].sort((a,b)=>Number(a[0])-Number(b[0])).map(([p,a])=>[p,[a]]),position,[1])[0]??1;
  return {...gradient, opacities:[...gradient.opacities,[position,alpha]]};
}

export function reorderedGradientSelection(previous: unknown[], next: unknown[], selected: number) {
  const identity = (stop: unknown) => JSON.stringify(stop, (_,value: unknown)=>typeof value==="number"?Number(value.toPrecision(ENGINE_COLOR_PRECISION)):value);
  const before=previous.map(identity), after=next.map(identity);
  if (JSON.stringify([...before].sort())!==JSON.stringify([...after].sort())) return selected;
  const selectedKey=before[selected];
  const index=after.findIndex(key=>key===selectedKey);
  return index<0?selected:index;
}
