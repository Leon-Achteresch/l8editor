import type { Snapshot } from "../../../src/editor/types/editor";

export interface NativeTextReplaceFixtureProps { initial:Snapshot }
export interface TextReplaceRenderMetric { phase:string; actualDuration:number; baseDuration:number; commitTime:number }
declare global { interface Window { n20RenderMetrics:TextReplaceRenderMetric[] } }
