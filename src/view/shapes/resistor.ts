import * as THREE from 'three';
import { add, cyl, mat, metal, tube, V } from '../build';
import type { Shape, ShapeInput } from '../shape';

const PAINT: Record<string, string> = {
  black: '#111111',
  brown: '#6b3a16',
  red: '#c81e1e',
  orange: '#f07818',
  yellow: '#f2d21b',
  green: '#1c8a3c',
  blue: '#2456c8',
  violet: '#7d3cb5',
  gray: '#8a8f94',
  white: '#f5f5f5',
};
/** Radius of the dog-bone body at a distance from its middle. */
const radius = (x: number) => {
  const a = Math.abs(x);
  if (a > 1.62) return 0.1;
  if (a > 1.15) return 0.1 + 0.43 * Math.sqrt(Math.max(0, 1 - ((a - 1.15) / 0.47) ** 2));
  const k = Math.min(1, Math.max(0, (a - 0.72) / 0.35));
  return 0.41 + 0.12 * k * k * (3 - 2 * k);
};

const shape: Shape = (group, { length, options }) => {
  const m = length / 2;
  const wire = metal();
  const outline = Array.from({ length: 57 }, (_, i) => {
    const x = -1.63 + (i * 3.26) / 56;
    return new THREE.Vector2(radius(x), x);
  });
  const body = add(
    group,
    new THREE.LatheGeometry(outline, 40),
    mat('#dcbf8a', { roughness: 0.32 }),
    m,
    0.75,
    0,
  );
  body.rotation.z = -Math.PI / 2;
  const bend = Math.min(0.6, m - 1.7);
  tube(
    group,
    [V(0, -1.2, 0), V(0, 0.4, 0), V(bend * 0.25, 0.72, 0), V(bend, 0.75, 0), V(m - 1.4, 0.75, 0)],
    0.1,
    wire,
  );
  tube(
    group,
    [
      V(m + 1.4, 0.75, 0),
      V(length - bend, 0.75, 0),
      V(length - bend * 0.25, 0.72, 0),
      V(length, 0.4, 0),
      V(length, -1.2, 0),
    ],
    0.1,
    wire,
  );
  (options.bands as string[]).forEach((c, i) => {
    const x = [-1.2, -0.5, 0, 1.2][i]!;
    const paint =
      c === 'gold'
        ? mat('#c9962a', { metalness: 0.75, roughness: 0.35 })
        : mat(PAINT[c]!, { roughness: 0.3 });
    cyl(group, radius(x) + 0.018, 0.22, paint, m + x, 0.75, 0, 'x');
  });
};
export default shape;

export function route({ length }: ShapeInput, from: string): THREE.Vector3[] {
  const p = [V(0, 0, 0), V(0, 0.75, 0), V(length, 0.75, 0), V(length, 0, 0)];
  return from === '1' ? p : p.reverse();
}
