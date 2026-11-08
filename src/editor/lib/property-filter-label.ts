const PROPERTY_FILTER_LABELS: Record<string, string> = {
  anchor: "Ankerpunkt", position: "Position", scale: "Skalierung", rotation: "Drehung",
  opacity: "Deckkraft", animated: "Animiert", effects: "Effekte",
};

export function propertyFilterLabel(filter: string) {
  return PROPERTY_FILTER_LABELS[filter] ?? filter;
}
