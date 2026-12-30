import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { describeLayout } from "./describe-layout";

const nothing = () => undefined;
const renderer = { shadowMap: {}, setRenderTarget: nothing, render: nothing, readRenderTargetPixels: nothing } as unknown as THREE.WebGLRenderer;

function layout(x: number, scale = 1) {
  const ball = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  ball.name = "Dose";
  ball.position.x = x;
  ball.scale.setScalar(scale);
  const scene = new THREE.Scene().add(ball);
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 100);
  camera.position.z = 9;
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  return describeLayout({ scene, camera, renderer, width: 160, height: 90 }, []);
}

describe("layout of the room", () => {
  it("describes an object", () => {
    expect(layout(0)[0]).toMatchObject({ name: "Dose", world: [0, 0, 0], size: [1, 1, 1], distance: 9 });
  });

  it("names an object without a valid place or size", () => {
    expect(() => layout(Number.NaN)).toThrow("„Dose“ hat in diesem Bild keine gültige Lage");
    expect(() => layout(0, Infinity)).toThrow("„Dose“");
  });
});
