import type { z } from "zod";
import type { loopSourceSchema,loopPlanSchema } from "../lib/loop-setup";
import type { PropertyFieldProps } from "../../../inspector/types/properties";

export type LoopSource=z.infer<typeof loopSourceSchema>;
export type LoopPlan=z.infer<typeof loopPlanSchema>;
export type LoopTarget=LoopSource["target"];
export interface LoopSetupDialogProps extends PropertyFieldProps { onClose:()=>void }
export interface LoopSetupFormProps extends LoopSetupDialogProps { source:LoopSource; onApplying:(applying:boolean)=>void }
