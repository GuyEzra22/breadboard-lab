import * as THREE from 'three';
import { add, box, metal, tube, V } from '../build';
import type { LiveState, Shape, ShapeInput } from '../shape';

const shape: Shape = (group, { length, options }) => {
  const m = length / 2;
  const Y = 1.9;
  const wire = metal();
  const lens = new THREE.MeshPhysicalMaterial({
    color: options.lens as string,
    transparent: true,
    opacity: 0.74,
    roughness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  lens.userData.own = true;
  // The rim, with its flat side next to the short (−) leg.
  const rim = new THREE.Shape();
  rim.absarc(0, 0, 1.13, 0.45, Math.PI * 2 - 0.45, false);
  rim.closePath();
  const mesh = add(
    group,
    new THREE.ExtrudeGeometry(rim, {
      depth: 0.35,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      curveSegments: 40,
    }),
    lens,
    m,
    Y,
    0,
  );
  mesh.rotation.x = -Math.PI / 2;
  // Body and dome in one smooth piece.
  const pts = [new THREE.Vector2(0.98, 0.35), new THREE.Vector2(0.97, 2.2)];
  for (let i = 1; i <= 16; i++) {
    const a = ((i / 16) * Math.PI) / 2;
    pts.push(new THREE.Vector2(Math.max(0.001, 0.97 * Math.cos(a)), 2.2 + 0.97 * Math.sin(a)));
  }
  add(group, new THREE.LatheGeometry(pts, 48), lens, m, Y, 0).name = 'lens';
  tube(
    group,
    [V(0, -1.2, 0), V(0, 0.2, 0), V(m - 0.5, Y - 0.5, 0), V(m - 0.5, Y + 0.6, 0)],
    0.11,
    wire,
  );
  tube(
    group,
    [V(length, -1.2, 0), V(length, 0.2, 0), V(m + 0.5, Y - 0.5, 0), V(m + 0.5, Y + 0.6, 0)],
    0.11,
    wire,
  );
  box(group, 0.7, 0.7, 0.3, wire, m + 0.35, Y + 1.1, 0);
  const cup = add(
    group,
    new THREE.CylinderGeometry(0.34, 0.2, 0.3, 24, 1, true),
    wire,
    m + 0.12,
    Y + 1.58,
    0,
  );
  cup.castShadow = false;
  box(group, 0.25, 0.9, 0.25, wire, m - 0.5, Y + 0.9, 0);
};
export default shape;

export function live(group: THREE.Group, { reading }: LiveState) {
  const lens = group.getObjectByName('lens') as THREE.Mesh;
  const material = lens.material as THREE.MeshPhysicalMaterial;
  const light = reading?.light ?? 0;
  material.emissive.copy(material.color);
  material.emissiveIntensity = light * 2.6;
  material.opacity = 0.74 + 0.2 * Math.min(1, light);
}
export function route({ length }: ShapeInput, from: string): THREE.Vector3[] {
  const m = length / 2;
  const p = [
    V(0, 0, 0),
    V(0, 0.2, 0),
    V(m - 0.5, 1.4, 0),
    V(m - 0.5, 3.3, 0),
    V(m + 0.5, 3.3, 0),
    V(m + 0.5, 1.4, 0),
    V(length, 0.2, 0),
    V(length, 0, 0),
  ];
  return from === '+' ? p : p.reverse();
}
