import type { z } from "zod";
import type { sourceColorContextSchema } from "../lib/color-context";
import type { ProjectItem } from "../../types/project-workspace";

export type SourceColorContextData = z.infer<typeof sourceColorContextSchema>;
export interface SourceColorContextProps { item:ProjectItem; generation:number; revision:number }
export interface ColorContextGroup { title:string; description?:string; rows:{label:string;value:string}[] }
