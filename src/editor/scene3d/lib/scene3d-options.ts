import { Box, Circle, Cone, Cylinder, FileBox, Square, Torus, Type } from "lucide-react";
import title from "../assets/title.webp";
import product from "../assets/product.webp";
import logo from "../assets/logo.webp";
import flythrough from "../assets/flythrough.webp";
import matte from "../assets/matte.webp";
import plastic from "../assets/plastic.webp";
import metal from "../assets/metal.webp";
import glass from "../assets/glass.webp";
import studio from "../assets/light-studio.webp";
import daylight from "../assets/light-daylight.webp";
import sunset from "../assets/light-sunset.webp";
import neon from "../assets/light-neon.webp";
import spotlight from "../assets/light-spotlight.webp";
import type { Scene3dChoice, Scene3dMaterial, Scene3dObject, Scene3dTemplateDefinition } from "../types/scene3d";

export const MODEL_EXTENSIONS = ["glb", "gltf", "obj", "stl", "fbx"];
export const DEFAULT_MATERIAL_COLOR = "#f2b83a";

export const SCENE3D_TEMPLATES: readonly Scene3dTemplateDefinition[] = [
  { id: "title", label: "3D-Titel", image: title, hint: "Text mit Tiefe dreht sich ins Bild" },
  { id: "product", label: "Produkt dreht sich", image: product, hint: "Modell oder Beispiel dreht sich einmal rundum" },
  { id: "logo", label: "Logo in 3D", image: logo, hint: "Ausgewähltes Bild, Form oder Text, sonst ein Beispiel" },
  { id: "flythrough", label: "Kamerafahrt", image: flythrough, hint: "Flug durch eine Szene mit Tiefenschärfe" },
];

export const SCENE3D_OBJECTS: readonly Scene3dObject[] = [
  { id: "text", label: "Text", icon: Type },
  { id: "cube", label: "Würfel", icon: Box },
  { id: "sphere", label: "Kugel", icon: Circle },
  { id: "cylinder", label: "Zylinder", icon: Cylinder },
  { id: "cone", label: "Kegel", icon: Cone },
  { id: "torus", label: "Ring", icon: Torus },
  { id: "plane", label: "Fläche", icon: Square },
  { id: "model", label: "Modell …", icon: FileBox },
];

export const SCENE3D_MATERIALS: readonly Scene3dChoice<Scene3dMaterial>[] = [
  { id: "matte", label: "Matt", image: matte },
  { id: "plastic", label: "Kunststoff", image: plastic },
  { id: "metal", label: "Metall", image: metal },
  { id: "glass", label: "Glas", image: glass },
];

export const SCENE3D_LIGHTS: readonly Scene3dChoice[] = [
  { id: "studio", label: "Studio", image: studio },
  { id: "daylight", label: "Tageslicht", image: daylight },
  { id: "sunset", label: "Abendsonne", image: sunset },
  { id: "neon", label: "Neon", image: neon },
  { id: "spotlight", label: "Spot", image: spotlight },
];

export const SCENE3D_CAMERA_MOVES: readonly Scene3dChoice[] = [
  { id: "orbit", label: "Umkreisen" },
  { id: "dollyIn", label: "Heranfahren" },
  { id: "dollyOut", label: "Wegfahren" },
  { id: "truck", label: "Seitwärts" },
  { id: "crane", label: "Anheben" },
];

export const SCENE3D_FOCUS: readonly Scene3dChoice[] = [
  { id: "0", label: "Alles scharf" },
  { id: "20", label: "Leicht" },
  { id: "60", label: "Stark" },
];
