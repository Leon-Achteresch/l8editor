import { Button } from '@/components/ui/button';
import type { Scenario, ScenarioBarProps } from './types/scenario';
const states: { value: Scenario; label: string }[] = [{value:'loaded',label:'Geladen'},{value:'empty',label:'Leer'},{value:'loading',label:'Laden'},{value:'error',label:'Fehler'},{value:'success',label:'Erfolg'}];
export function ScenarioBar({value,onChange}: ScenarioBarProps) {
  return <nav className="lab" aria-label="Mockup-Testzustand"><span className="eyebrow">KONZEPT · TESTZUSTAND</span><div>{states.map(state=><Button key={state.value} size="xs" variant={state.value===value?'secondary':'ghost'} aria-pressed={state.value===value} onClick={()=>onChange(state.value)}>{state.label}</Button>)}</div><small>Simulation · keine Dateien werden verändert</small></nav>;
}
