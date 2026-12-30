// A 9V battery with a clip cable. The origin is the mouth of the socket it's plugged into.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BLACK_WIRE, RED_WIRE } from '../../parts/wire-colors';
import { add, cyl, decal, mat, metal, tube, V } from '../build';
import type { Shape } from '../shape';

const Y = -4.35; // middle of the battery, lying on the table
const cable = (s: number) => [
  V(-8.7, Y + 0.2, s * 1.3),
  V(-7.4, Y + 0.6, s * 1.1),
  V(-6.6, -1.6, s * 0.7),
  V(-5.9, -0.2, s * 0.45),
  V(-4.6, 0, s * 0.3),
];

export function plug(group: THREE.Group) {
  const black = mat('#1b1d20', { roughness: 0.55 });
  cyl(group, 1.55, 4.2, black, -2.3, 0, 0, 'x');
  cyl(group, 1.02, 2.6, metal(), 0.7, 0, 0, 'x');
  cyl(group, 0.8, 1.4, black, -4.9, 0, 0, 'x');
}
const shape: Shape = group => {
  add(
    group,
    new RoundedBoxGeometry(13, 6.9, 10.4, 4, 0.5),
    mat('#c9672a', { metalness: 0.35, roughness: 0.35 }),
    -22.3,
    Y,
    0,
  );
  add(
    group,
    new RoundedBoxGeometry(5.8, 6.9, 10.4, 4, 0.5),
    mat('#20262b', { metalness: 0.35, roughness: 0.35 }),
    -13.1,
    Y,
    0,
  );
  add(group, new RoundedBoxGeometry(1.5, 5, 9.4, 3, 0.3), mat('#1b1d20'), -9.4, Y, 0);
  decal(group, 12, 8, -22.3, Y + 3.48, 0, 40, ctx => {
    ctx.fillStyle = '#fff';
    ctx.font = '700 5px "Barlow Semi Condensed", sans-serif';
    ctx.fillText('9V', 0, 0.2);
  });
  plug(group);
  tube(group, cable(1), 0.3, mat(BLACK_WIRE, { roughness: 0.45 }));
  tube(group, cable(-1), 0.3, mat(RED_WIRE, { roughness: 0.45 }));
};
export default shape;
/** Out through the red cable, back through the black one. */
export const route = () => [
  V(0, 0, 0.3),
  ...cable(1).reverse(),
  V(-13, Y, 1.4),
  V(-16, Y, 0),
  V(-13, Y, -1.4),
  ...cable(-1),
  V(0, 0, -0.3),
];
