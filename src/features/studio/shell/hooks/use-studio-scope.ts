import { useLayoutEffect } from "react";

export function useStudioScope(studio: boolean) {
  useLayoutEffect(() => {
    if (!studio) return;
    const { dataset } = document.documentElement;
    dataset.view = "studio";
    return () => { delete dataset.view; };
  }, [studio]);
}
