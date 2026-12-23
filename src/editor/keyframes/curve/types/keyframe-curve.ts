export type KeyframeCurveKind = "soft" | "linear" | "hold";

export interface KeyframeCurve {
  kind: KeyframeCurveKind;
  leave: string;
  arrive: string;
}

export interface KeyframeCurvePreviewProps {
  path: string;
}
