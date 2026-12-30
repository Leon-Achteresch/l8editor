import * as THREE from "three";
import type { StageObject } from "../../../types/stage-messages";
import type { LayoutView } from "../types/layout";
import { htmlLayout } from "./html-layout";
import { layoutEntries } from "./layout-entries";
import { screenBox } from "./screen-box";
import { visibleShares } from "./visible-share";

const MOST_OBJECTS = 60;

const rounded = (value: number, digits: number) => Number(value.toFixed(digits)) + 0;

function tidy(object: StageObject): StageObject {
  if (![...object.box, ...object.world, ...object.size, object.distance, object.visible].every(Number.isFinite)) {
    throw new Error(`„${object.name}“ hat in diesem Bild keine gültige Lage oder Größe (NaN oder unendlich). position, rotation und scale prüfen: Oft teilt eine Rechnung durch 0 oder ein Wert fehlt.`);
  }
  const triple = (values: [number, number, number]) => values.map((value) => rounded(value, 2)) as [number, number, number];
  return { ...object, box: object.box.map((value) => rounded(value, 1)) as StageObject["box"], world: triple(object.world), size: triple(object.size), distance: rounded(object.distance, 2), visible: rounded(Math.min(1, Math.max(0, object.visible)), 2) };
}

export function describeLayout(view: LayoutView, overlays: string[]): StageObject[] {
  const entries = layoutEntries(view.scene).slice(0, MOST_OBJECTS);
  const shares = entries.length > 0 ? visibleShares(entries, view) : [];
  const solid = entries.map((entry, index): StageObject => {
    const { box, world } = screenBox(entry.meshes, view.camera, view.width, view.height);
    const center = world.getCenter(new THREE.Vector3());
    return {
      name: entry.name,
      kind: entry.kind,
      box,
      world: center.toArray(),
      size: world.getSize(new THREE.Vector3()).toArray(),
      distance: center.distanceTo(new THREE.Vector3().setFromMatrixPosition(view.camera.matrixWorld)),
      visible: shares[index],
      ...(entry.text ? { text: entry.text } : {}),
    };
  });
  return [...overlays.flatMap((markup) => htmlLayout(markup, view.width, view.height)), ...solid].map(tidy);
}
