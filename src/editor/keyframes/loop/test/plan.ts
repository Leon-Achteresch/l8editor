import { loopPlanSchema } from "../lib/loop-setup";
import type { LoopSource } from "../types/loop-setup";

// Synthetic transport responses only. Native tests evaluate the actual expression engine.
export function syntheticLoopPlan(source:LoopSource,periodSeconds=2,offsetSeconds=0) {
  const selected=source.keys.filter(k=>k.selected);const first=selected[0],last=selected.at(-1);
  if(!first || !last)throw new Error("Synthetic range missing");
  const config={firstLayerTick:first.layerTick,lastLayerTick:last.layerTick,startCompTick:first.compTick,endCompTick:last.compTick,
    periodTick:String(Math.round(periodSeconds*254016000000)),offsetTick:String(Math.round(offsetSeconds*254016000000))};
  const expression=`// l8editor.cycle.v1 ${JSON.stringify(config)}\nvar period = ${periodSeconds};\nvar phase = ((time - ${source.rangeStart} - (${offsetSeconds})) % period + period) % period;\nthisProperty.valueAtTime(${source.rangeStart} + phase / period * (${source.rangeEnd} - ${source.rangeStart}));`;
  const samples=[-0.25,0,0.25,0.5,1,1.25].map(f=>{
    const time=source.rangeStart+offsetSeconds+periodSeconds*f;const phase=((time-source.rangeStart-offsetSeconds)%periodSeconds+periodSeconds)%periodSeconds;
    return {compSeconds:time,sourceCompSeconds:source.rangeStart+phase/periodSeconds*source.rangeDuration,valueJson:JSON.stringify({t:"Scalar",v:phase/periodSeconds*100})};
  });
  return loopPlanSchema.parse({source,settings:{periodSeconds,offsetSeconds},config,expression,changed:source.expressionBefore!==expression,samples});
}
