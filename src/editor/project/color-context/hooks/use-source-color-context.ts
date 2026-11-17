import { useQuery } from "@tanstack/react-query";
import { engineCall } from "../../../lib/engine";
import { sourceColorContextSchema } from "../lib/color-context";
import type { SourceColorContextProps } from "../types/color-context";

export function useSourceColorContext({item,generation,revision}:SourceColorContextProps){
  return useQuery({
    queryKey:["project-color-context",generation,revision,item.id,item.name,item.type],
    queryFn:async()=>{
      const parsed=sourceColorContextSchema.safeParse(await engineCall("project.colorContext",{item:item.id}));
      if(!parsed.success)throw new Error("Farbkontext ist unvollständig oder ungültig.");
      if(parsed.data.item.id!==item.id||parsed.data.item.name!==item.name||parsed.data.item.type!==item.type)throw new Error("Quellauswahl ist nicht mehr aktuell.");
      return parsed.data;
    },
    staleTime:0,gcTime:60_000,retry:false,refetchOnWindowFocus:false,placeholderData:undefined,
  });
}
