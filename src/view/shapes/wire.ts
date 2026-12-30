import type { Vector3 } from 'three';
import { cyl, box, mat, metal, tube, V } from '../build';
import type { Shape, ShapeInput } from '../shape';

/** Heights where the colored part begins and ends, and the points it bends through. */
function curve({ length: L, rise, options }: ShapeInput) {
  const a = 0.9;
  const b = rise + (options.socket ? 2.5 : 0.9);
  const top = Math.max(a, b) + 1 + Math.min(5, L * 0.15);
  const lean = Math.min(0.42, L * 0.04);
  return [
    V(0, a, 0),
    V(lean, a + (top - a) * 0.6, 0),
    V(L * 0.25, top * 0.98, 0),
    V(L / 2, top * 1.03, 0),
    V(L * 0.75, top * 0.98, 0),
    V(L - lean, b + (top - b) * 0.6, 0),
    V(L, b, 0),
  ];
}
const shape: Shape = (group, input) => {
  const { length: L, rise, props, options } = input;
  const black = mat('#1b1f23', { roughness: 0.6 });
  tube(group, curve(input), 0.27, mat(props.color as string, { roughness: 0.38 }));
  cyl(group, 0.11, 2.2, metal(), 0, -0.3, 0);
  cyl(group, 0.36, 1.05, black, 0, 0.62, 0);
  if (options.socket) box(group, 0.86, 2.6, 0.86, black, L, rise + 1.3, 0);
  else {
    cyl(group, 0.11, 2.2, metal(), L, rise - 0.3, 0);
    cyl(group, 0.36, 1.05, black, L, rise + 0.62, 0);
  }
};
export default shape;
export function route(input: ShapeInput, from: string): Vector3[] {
  const p = [V(0, 0, 0), ...curve(input), V(input.length, input.rise, 0)];
  return from === '1' ? p : p.reverse();
}
