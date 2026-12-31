import { fontFamilies } from "@/lib/font-families";

const SAMPLE = "mmmmMMWli1O0@# fjord";
const SIZE = "72px";

export function isFontInstalled(family: string): boolean {
  const names = fontFamilies(family);
  const context = document.createElement("canvas").getContext("2d");
  if (names === null || !context) return true;
  const width = (families: string) => { context.font = `${SIZE} ${families}`; return context.measureText(SAMPLE).width; };
  return ["monospace", "serif", "sans-serif"].some((generic) => width(generic) !== width(`${names}, ${generic}`));
}
