import { z } from "zod";
import type { PathDraft, PathPoint } from "../types/path-input";

const draftNumber = z.union([z.number().finite(), z.literal("")]);
const draftPoint = z.tuple([draftNumber, draftNumber]);
const finitePoint = z.tuple([z.number().finite(), z.number().finite()]);
const pathDraftSchema = z.object({vertices:z.array(draftPoint),in_tangents:z.array(draftPoint),out_tangents:z.array(draftPoint),closed:z.boolean()}).passthrough();
const pathSchema = z.object({vertices:z.array(finitePoint),in_tangents:z.array(finitePoint),out_tangents:z.array(finitePoint),closed:z.boolean()}).passthrough();
const PREVIEW_PADDING = 12;

export function readPathDraft(draft: string) {
  try {
    const raw:unknown=JSON.parse(draft);
    const envelope=z.object({t:z.literal("Path"),v:z.unknown()}).passthrough().safeParse(raw);
    const result=pathDraftSchema.safeParse(envelope.success?envelope.data.v:raw);
    return result.success?{path:result.data,envelope:envelope.success?envelope.data:null}:null;
  } catch {return null;}
}

export function changePathDraft(draft: string, change:(path:PathDraft)=>PathDraft) {
  const parsed=readPathDraft(draft);
  if(!parsed)return draft;
  return JSON.stringify({...parsed.envelope,t:"Path",v:change(parsed.path)});
}

export function parsePathDraft(draft: string) {
  const parsed=readPathDraft(draft);
  if(!parsed){const value:unknown=JSON.parse(draft);return value;}
  return {...parsed.envelope,t:"Path",v:pathSchema.parse(parsed.path)};
}

export function pathPreview(path: PathDraft) {
  if (!path.vertices.length) return null;
  const points=[...path.vertices,...path.in_tangents,...path.out_tangents];
  if(points.some(point=>point.some(value=>value==="")))return null;
  const at=(index:number):[number,number]=>{const point=path.vertices[index];return [Number(point?.[0]??0),Number(point?.[1]??0)];};
  const handle=(index:number,tangents:PathPoint[]):[number,number]=>{const p=at(index),t=tangents[index];return [p[0]+Number(t?.[0]??0),p[1]+Number(t?.[1]??0)];};
  const start=at(0), bounds=path.vertices.flatMap((_,index)=>[at(index),handle(index,path.in_tangents),handle(index,path.out_tangents)]);
  const xs=bounds.map(point=>point[0]),ys=bounds.map(point=>point[1]);
  const left=xs.reduce((a,b)=>Math.min(a,b),Infinity),top=ys.reduce((a,b)=>Math.min(a,b),Infinity);
  const width=Math.max(1,xs.reduce((a,b)=>Math.max(a,b),-Infinity)-left),height=Math.max(1,ys.reduce((a,b)=>Math.max(a,b),-Infinity)-top);
  const padding=Math.max(width,height)*PREVIEW_PADDING/100;
  const viewBox=[left-padding,top-padding,width+padding*2,height+padding*2];
  if(!viewBox.every(Number.isFinite))return null;
  let d=`M ${start.join(" ")}`;
  const segments=path.closed?path.vertices.length:path.vertices.length-1;
  for(let index=0;index<segments;index++){
    const next=(index+1)%path.vertices.length;
    d+=` C ${handle(index,path.out_tangents).join(" ")} ${handle(next,path.in_tangents).join(" ")} ${at(next).join(" ")}`;
  }
  if(path.closed)d+=" Z";
  return {d,markerRadius:Math.max(width,height)/40,viewBox:viewBox.join(" ")};
}
