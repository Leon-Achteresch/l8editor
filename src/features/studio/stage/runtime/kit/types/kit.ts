import type * as THREE from "three";
import type { StageMedia } from "../../../types/stage-messages";
import type { HtmlSurface, Markup } from "../../html/types/html-surface";
import type { Triple } from "../../render/types/look";

export type MaterialOptions = THREE.MeshPhysicalMaterialParameters & { detail?: number };
export type MaterialFactory = (options?: MaterialOptions) => THREE.MeshPhysicalMaterial;
export type MaterialName = "clay" | "satin" | "gloss" | "chrome" | "brushed" | "gold" | "glass" | "frosted" | "neon" | "paper" | "wood" | "fabric" | "screen";
export type ScreenSource = Markup | HtmlSurface | StageMedia | THREE.Texture;

export interface TextOptions {
  font?: string;
  size?: number;
  depth?: number;
  bevel?: number;
  material?: THREE.Material;
  spacing?: number;
  lineHeight?: number;
  align?: "left" | "center" | "right";
  width?: number;
  bend?: number;
  name?: string;
}

export interface TextGroup extends THREE.Group {
  letters: THREE.Mesh[];
  words: THREE.Group[];
  lines: THREE.Group[];
  width: number;
  height: number;
}

export interface BackdropOptions {
  color?: string;
  colorTop?: string | null;
  y?: number;
  depth?: number;
  radius?: number;
  reflection?: number;
  blur?: number;
  shadow?: number;
}

export interface FloorOptions {
  color?: string;
  y?: number;
  reflection?: number;
  blur?: number;
  shadow?: number;
  size?: number;
}

export interface CatcherOptions {
  y?: number;
  strength?: number;
  size?: number;
}

export interface BoxOptions {
  radius?: number;
  material?: THREE.Material;
  name?: string;
}

export interface PhoneOptions {
  screen?: ScreenSource;
  color?: string;
  height?: number;
  name?: string;
}

export interface LaptopOptions {
  screen?: ScreenSource;
  color?: string;
  width?: number;
  open?: number;
  name?: string;
}

export interface LaptopGroup extends THREE.Group {
  lid: THREE.Group;
  setOpen: (degrees: number) => void;
}

export interface BrowserOptions {
  screen?: ScreenSource;
  width?: number;
  height?: number;
  title?: string;
  dark?: boolean;
  name?: string;
}

export interface CardOptions {
  html?: Markup;
  width?: number;
  height?: number;
  radius?: number;
  depth?: number;
  color?: string;
  name?: string;
}

export interface TubeOptions {
  radius?: number;
  material?: THREE.Material;
  closed?: boolean;
  smooth?: boolean;
  name?: string;
}

export interface TubeMesh extends THREE.Mesh {
  grow: (progress: number, from?: number) => void;
  at: (progress: number) => THREE.Vector3;
}

export interface SvgOptions {
  height?: number;
  width?: number | null;
  depth?: number;
  bevel?: number;
  material?: THREE.Material | null;
  name?: string;
}

export interface SvgGroup extends THREE.Group {
  parts: THREE.Mesh[];
}

export interface PictureOptions {
  width?: number | null;
  height?: number | null;
  radius?: number;
  depth?: number;
  name?: string;
}

export interface VideoOptions extends PictureOptions {
  from?: number;
  speed?: number;
  loop?: boolean;
}

export interface ModelOptions {
  height?: number | null;
  size?: number;
  material?: THREE.Material | null;
  name?: string;
}

export interface ConfettiOptions {
  count?: number;
  colors?: string[];
  from?: Triple;
  spread?: number;
  power?: number;
  size?: number;
  floor?: number | null;
  seed?: number | string;
}

export interface ConfettiMesh extends THREE.InstancedMesh {
  play: (time: number) => void;
}

export interface GridCell {
  index: number;
  x: number;
  y: number;
  z: number;
  column: number;
  row: number;
  layer: number;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
  color: THREE.Color;
}

export interface GridOptions {
  count?: [number, number, number];
  gap?: number | Triple;
  geometry?: THREE.BufferGeometry | null;
  material?: THREE.Material;
  name?: string;
}

export interface GridMesh extends THREE.InstancedMesh {
  each: (change: (cell: GridCell) => void) => void;
}

export interface BarsOptions {
  values: number[];
  colors?: string[];
  width?: number;
  height?: number;
  depth?: number;
  gap?: number;
  radius?: number;
  material?: MaterialName;
  name?: string;
}

export interface BarsGroup extends THREE.Group {
  bars: THREE.Mesh[];
  tops: THREE.Object3D[];
  grow: (progress: number | ((index: number) => number)) => void;
}

export interface Kit {
  text: (text: string, options?: TextOptions) => Promise<TextGroup>;
  material: Record<MaterialName, MaterialFactory>;
  mesh: (geometry: THREE.BufferGeometry, material?: THREE.Material, name?: string) => THREE.Mesh;
  roundedBox: (width: number, height: number, depth: number, options?: BoxOptions) => THREE.Mesh;
  sphere: (radius: number, options?: Omit<BoxOptions, "radius">) => THREE.Mesh;
  tube: (points: Triple[], options?: TubeOptions) => TubeMesh;
  stand: <T extends THREE.Object3D>(object: T, y?: number) => T;
  backdrop: (options?: BackdropOptions) => THREE.Mesh;
  floor: (options?: FloorOptions) => THREE.Mesh;
  shadowCatcher: (options?: CatcherOptions) => THREE.Mesh;
  screen: (width: number, height: number, markup: Markup) => HtmlSurface;
  phone: (options?: PhoneOptions) => Promise<THREE.Group>;
  laptop: (options?: LaptopOptions) => Promise<LaptopGroup>;
  browser: (options?: BrowserOptions) => Promise<THREE.Group>;
  card: (options?: CardOptions) => THREE.Group;
  svg: (source: string | StageMedia, options?: SvgOptions) => Promise<SvgGroup>;
  image: (source: StageMedia, options?: PictureOptions) => Promise<THREE.Group>;
  video: (source: StageMedia, options?: VideoOptions) => Promise<THREE.Group>;
  model: (source: StageMedia, options?: ModelOptions) => Promise<THREE.Group>;
  confetti: (options?: ConfettiOptions) => ConfettiMesh;
  grid: (options?: GridOptions) => GridMesh;
  bars: (options: BarsOptions) => BarsGroup;
}
