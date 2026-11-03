import { useState } from "react";
import { changeGradientDraft, gradientColorFromHex, readGradientDraft, insertGradientColor, insertGradientOpacity, reorderedGradientSelection } from "../lib/gradient";
import type { GradientDraft, GradientInputProps } from "../types/gradient-input";

export function useGradientInput({ draft, onChange }: GradientInputProps) {
  const [colorIndex, setColorIndex] = useState(0);
  const [opacityIndex, setOpacityIndex] = useState(0);
  const gradient = readGradientDraft(draft)?.gradient;
  const [previousDraft, setPreviousDraft] = useState(draft);
  if (previousDraft !== draft) {
    const previous = readGradientDraft(previousDraft)?.gradient;
    setPreviousDraft(draft);
    if (previous && gradient) {
      setColorIndex(reorderedGradientSelection(previous.colors, gradient.colors, colorIndex));
      setOpacityIndex(reorderedGradientSelection(previous.opacities, gradient.opacities, opacityIndex));
    }
  }
  const colorSelection = Math.max(0, Math.min(colorIndex, (gradient?.colors.length ?? 1)-1));
  const opacitySelection = Math.max(0, Math.min(opacityIndex, (gradient?.opacities.length ?? 1)-1));
  const change = (update: (gradient: GradientDraft) => GradientDraft) => onChange(current=>changeGradientDraft(current, update));
  const setColor = (field: "position" | "color" | "alpha", value: number | "" | string) => change(current => ({...current, colors: current.colors.map((stop,index)=>{
    if (index!==colorSelection) return stop;
    if (field==="color") return [stop[0], [...gradientColorFromHex(String(value)), stop[1][3]]];
    const numeric=typeof value==="number"?value:"";
    return field==="position"?[numeric,stop[1]]:[stop[0],[stop[1][0],stop[1][1],stop[1][2],numeric]];
  })}));
  const setOpacity = (field: "position" | "alpha", value: number | "") => change(current=>({...current, opacities:current.opacities.map((stop,index)=>index===opacitySelection ? (field==="position"?[value,stop[1]]:[stop[0],value]):stop)}));
  const addColor = () => { setColorIndex(gradient?.colors.length ?? 0); change(insertGradientColor); };
  const addOpacity = () => { setOpacityIndex(gradient?.opacities.length ?? 0); change(insertGradientOpacity); };
  return { gradient, colorSelection, opacitySelection, setColorIndex, setOpacityIndex, setColor, setOpacity, addColor, addOpacity,
    removeColor:()=>change(current=>({...current, colors:current.colors.filter((_,index)=>index!==colorSelection)})),
    removeOpacity:()=>change(current=>({...current, opacities:current.opacities.filter((_,index)=>index!==opacitySelection)})),
  };
}
