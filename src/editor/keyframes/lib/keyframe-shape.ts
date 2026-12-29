const LINEAR = "M5 0L0 5L5 10Z";
const HOLD = "M5 1H1V9H5Z";
const EASED = "M5 0H.5L3.5 5L.5 10H5Z";

export function keyframeSide(interpolation: string) {
  const name = interpolation.toLowerCase();
  if (name === "hold") return HOLD;
  return name === "linear" ? LINEAR : EASED;
}
