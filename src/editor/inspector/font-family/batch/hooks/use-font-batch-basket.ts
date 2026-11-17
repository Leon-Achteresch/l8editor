import { useContext, useState } from "react";
import { useStore } from "zustand";
import { FontBatchContext, createFontBatchStore } from "../lib/font-batch-store";

export function useFontBatchBasket() {
  const shared = useContext(FontBatchContext);
  const [local] = useState(createFontBatchStore);
  return useStore(shared ?? local);
}
