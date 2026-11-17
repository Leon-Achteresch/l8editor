import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { SourceColorDetails } from "./SourceColorDetails";
import type { SourceColorContextProps } from "./types/color-context";
import "./color-context.css";

export function SourceColorContext(props:SourceColorContextProps){
  return <div className="source-color-context"><MotionDisclosure lazy title="Farbkontext"><SourceColorDetails {...props}/></MotionDisclosure></div>;
}
