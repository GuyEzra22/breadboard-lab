import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { add, box, cyl, mat, metal } from '../build';
import type { LiveState, Place, Shape, ShapeInput } from '../shape';

const shape: Shape = group => {
  add(
    group,
    new RoundedBoxGeometry(2.4, 1.25, 2.4, 3, 0.12),
    mat('#22282d', { roughness: 0.6 }),
    1,
    0.72,
    -1.5,
  );
  add(
    group,
    new RoundedBoxGeometry(2.34, 0.14, 2.34, 2, 0.05),
    mat('#aeb5ba', { metalness: 0.85, roughness: 0.42 }),
    1,
    1.4,
    -1.5,
  );
  for (const x of [-0.86, 0.86])
    for (const z of [-0.86, 0.86])
      add(
        group,
        new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        mat('#1a1e22'),
        1 + x,
        1.46,
        -1.5 + z,
      );
  cyl(group, 0.82, 0.08, mat('#14181b'), 1, 1.48, -1.5);
  const cap = [
    [0, 1.0],
    [0.55, 1.0],
    [0.66, 0.96],
    [0.7, 0.86],
    [0.7, 0],
  ]
    .reverse()
    .map(([r, y]) => new THREE.Vector2(r!, y!));
  const top = add(
    group,
    new THREE.LatheGeometry(cap, 40),
    mat('#2d3338', { roughness: 0.45 }),
    1,
    1.45,
    -1.5,
  );
  top.name = 'cap';
  top.userData.action = 'press';
  for (const x of [0, 2])
    for (const s of [1, -1]) {
      box(group, 0.3, 0.12, 0.5, metal(), x, 0.55, -1.5 + 1.35 * s);
      box(group, 0.3, 2, 0.12, metal(), x, -0.4, -1.5 + 1.5 * s);
    }
};
export default shape;

export function live(group: THREE.Group, { pressed }: LiveState) {
  group.getObjectByName('cap')!.position.y = pressed ? 1.12 : 1.45;
}
export function route(_: ShapeInput, from: string, to: string, at: Place): THREE.Vector3[] {
  return [at(from), at(from).setY(0.7), at(to).setY(0.7), at(to)];
}
