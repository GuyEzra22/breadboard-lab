// The MB102 module. Positions are measured from its front + leg.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { add, box, cyl, decal, mat, metal, V } from '../build';
import type { LiveState, Place, Shape, ShapeInput } from '../shape';

const T = 2.3; // top of the green board
const JUMPER = { '5': -0.05, '3.3': 1.05, off: 0.5 } as Record<string, number>;

const shape: Shape = (group, { props }) => {
  const black = mat('#1b1d20', { roughness: 0.6 });
  const gold = mat('#d6a93a', { metalness: 0.9, roughness: 0.3 });
  const material = metal();
  // Positions are written like in the reference model, where the first leg is at x -29, z 8.5.
  const B = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) =>
    box(group, w, h, d, m, x + 29, y, z - 8.5);
  const C = (
    r: number,
    h: number,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    axis?: 'x',
  ) => cyl(group, r, h, m, x + 29, y, z - 8.5, axis);
  add(
    group,
    new RoundedBoxGeometry(13, 0.6, 21.2, 3, 0.22),
    mat('#123c33', { roughness: 0.38 }),
    -3.5,
    T - 0.3,
    -8.5,
  );
  for (const s of [1, -1]) {
    B(2, T - 0.6, 2, black, -28.5, (T - 0.6) / 2, 9 * s);
    for (const x of [-29, -28])
      for (const z of [8.5, 9.5]) B(0.25, 3.2, 0.25, gold, x, -0.4, z * s);
  }
  add(group, new RoundedBoxGeometry(5.6, 4.3, 3.6, 3, 0.25), black, -8.9, T + 2.15, -15);
  C(1.25, 0.1, mat('#4a4d50'), -40.72, T + 2.15, -6.5, 'x');
  C(1.05, 0.14, mat('#050505'), -40.72, T + 2.15, -6.5, 'x');
  B(5.4, 2.8, 5.4, material, -38, T + 1.4, 0);
  B(0.1, 2.2, 4.7, mat('#0c0c0c'), -40.7, T + 1.4, 0);
  B(0.12, 0.7, 3.9, mat('#f2f2f2'), -40.72, T + 1.7, 0);
  B(3.2, 2.4, 3.2, mat('#30353a'), -37.2, T + 1.2, 6.3);
  const mesh = add(
    group,
    new RoundedBoxGeometry(1.9, 1.6, 1.9, 3, 0.2),
    mat('#c4c9cc', { roughness: 0.7 }),
    -8.2,
    T + (props.on ? 2.6 : 3.05),
    -2.2,
  );
  mesh.userData.action = 'switch';
  const lamp = new THREE.MeshStandardMaterial({
    color: '#2f5c3a',
    emissive: '#2bff6a',
    emissiveIntensity: 0,
  });
  lamp.userData.own = true;
  B(0.9, 0.5, 0.6, lamp, -34.4, T + 0.24, 7.2).name = 'lamp';
  for (const z of [-3.6, 3.6]) {
    B(1.5, 0.7, 2.6, black, -32.4, T + 0.4, z);
    B(0.7, 0.1, 1.3, material, -33.5, T + 0.1, z);
    for (const d of [-0.9, 0, 0.9]) B(0.7, 0.1, 0.3, material, -31.4, T + 0.1, z + d);
  }
  for (const z of [-0.9, 1.6]) {
    const x = z > 0 ? -32.6 : -32.4;
    C(1, 2.1, mat('#2a2f55'), x, T + 1.05, z);
    C(0.92, 0.05, material, x, T + 2.12, z);
  }
  for (const x of [-27.6, -28.6]) {
    B(1, 0.9, 4, black, x, T + 0.45, 0);
    for (const z of [-1.5, -0.5, 0.5, 1.5]) B(0.24, 2.4, 0.24, gold, x, T + 1.2, z);
  }
  for (const [s, side] of [
    [1, 'front'],
    [-1, 'back'],
  ] as const) {
    B(3, 0.9, 1, black, -28.5, T + 0.45, 5.6 * s);
    for (const x of [-29.5, -28.5, -27.5]) B(0.24, 2.4, 0.24, gold, x, T + 1.2, 5.6 * s);
    // Off: the cap sits on one pin only, turned aside, so it joins nothing.
    const off = props[side] === 'off';
    const cap = B(
      1.95,
      2,
      0.95,
      mat('#ffd21f', { roughness: 0.45 }),
      -29 + JUMPER[props[side] as string]!,
      T + 2,
      (5.6 + (off ? 0.55 : 0)) * s,
    );
    if (off) cap.rotation.y = Math.PI / 2;
    cap.userData.action = side;
  }
  decal(group, 13, 21.2, -3.5, T + 0.02, -8.5, 60, ctx => {
    ctx.fillStyle = '#eef7f2';
    ctx.font = '600 .74px "Barlow Semi Condensed", sans-serif';
    for (const s of [1, -1]) {
      ctx.fillText('5V', 2.7, 7 * s);
      ctx.fillText('3.3V', 5.1, 7 * s);
    }
    for (const [z, t] of [
      [-1.5, '+'],
      [0.5, '−'],
    ] as const)
      ctx.fillText(t, 5.9, z + 0.5);
    ctx.font = '700 1px "Barlow Semi Condensed", sans-serif';
    for (const [z, t] of [
      [-9.6, '+'],
      [-8.4, '−'],
      [8.4, '+'],
      [9.6, '−'],
    ] as const)
      ctx.fillText(t, 1.9, z);
    ctx.font = '600 .74px "Barlow Semi Condensed", sans-serif';
    ctx.fillText('ON / OFF', -4.6, 8.9);
    ctx.fillText('6.5–12V IN', -3.9, -9.2);
  });
};
export default shape;

export function live(group: THREE.Group, { reading }: LiveState) {
  const lamp = group.getObjectByName('lamp') as THREE.Mesh;
  (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = reading?.light ? 4 : 0;
}
export function route(_: ShapeInput, from: string, to: string, at: Place): THREE.Vector3[] {
  const out = from === 'in+';
  const leg = at(out ? to : from);
  const z = leg.z > -8 ? -4.5 : -12.5;
  const p = [
    V(-11.7, 4.45, -15),
    V(-7, 4.45, -15),
    V(-5.5, 2.6, -13),
    V(-3.4, 2.6, z),
    leg.clone().setY(2.6),
    leg,
  ];
  return out ? p : p.reverse();
}
