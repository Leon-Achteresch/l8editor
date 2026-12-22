import type { DragPlacement } from "./drag-layers";

export interface FakeDraw {
  texture: object | null;
  uniforms: Record<string, number[]>;
}

export interface FakeWebGl {
  context: WebGL2RenderingContext;
  draws: FakeDraw[];
  live: Set<object>;
  created: Record<string, number>;
  lose: () => void;
}

export interface DragPacketLayer extends Pick<DragPlacement, "id"> {
  width?: number;
  height?: number;
  offset?: [number, number];
  scale?: number;
  opacity?: number;
  placed?: boolean;
}
