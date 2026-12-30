import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

const CREASE = 0.6;
const FLAT = 0.9999;
const CORNER_STEPS = 20;
const BEVEL_STEPS = 6;

export function smoothSolid(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const smooth = toCreasedNormals(geometry, CREASE);
  const { position, normal } = smooth.attributes;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let index = 0; index < position.count; index += 3) {
    a.fromBufferAttribute(position, index);
    b.fromBufferAttribute(position, index + 1).sub(a);
    c.fromBufferAttribute(position, index + 2).sub(a);
    const facing = b.cross(c).normalize().z;
    if (Math.abs(facing) < FLAT) continue;
    for (let corner = 0; corner < 3; corner++) normal.setXYZ(index + corner, 0, 0, Math.sign(facing));
  }
  return smooth;
}

export function roundedShape(width: number, height: number, radius: number): THREE.Shape {
  const r = Math.max(0.0001, Math.min(radius, width / 2 - 0.0001, height / 2 - 0.0001));
  const [x, y] = [width / 2, height / 2];
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r);
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y);
  shape.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + r);
  shape.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

export function flatPanel(width: number, height: number, radius: number): THREE.BufferGeometry {
  const geometry = new THREE.ShapeGeometry(roundedShape(width, height, radius), CORNER_STEPS);
  const { position, uv } = geometry.attributes;
  for (let index = 0; index < position.count; index++) uv.setXY(index, position.getX(index) / width + 0.5, position.getY(index) / height + 0.5);
  return geometry;
}

export function slab(width: number, height: number, depth: number, radius: number, bevel: number): THREE.BufferGeometry {
  const edge = Math.min(bevel, depth / 2 - 0.0001);
  const shape = roundedShape(width - edge * 2, height - edge * 2, radius - edge);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth - edge * 2, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelSegments: BEVEL_STEPS, curveSegments: CORNER_STEPS });
  geometry.translate(0, 0, -(depth - edge * 2) / 2);
  return smoothSolid(geometry);
}
