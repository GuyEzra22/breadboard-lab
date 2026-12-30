// A wall adapter lying on the table. The origin is the mouth of the socket it's plugged into.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { add, cyl, decal, mat, metal, tube, V } from '../build';
import type { Shape } from '../shape';
import { plug } from './battery';

const cable = () => [
  V(-5.4, 0, 0),
  V(-7.5, -1, 0.3),
  V(-9.5, -6.9, 1.5),
  V(-13, -7.35, 3.5),
  V(-15.5, -7, 1.5),
  V(-17.4, -5.4, 0),
];
const shape: Shape = group => {
  const black = mat('#262b30', { roughness: 0.6 });
  add(group, new RoundedBoxGeometry(11, 6.6, 9, 4, 0.9), black, -23, -4.45, 0);
  for (const z of [-2.2, 2.2]) cyl(group, 0.55, 6, metal(), -31, -4.45, z, 'x');
  decal(group, 9, 6, -23, -1.12, 0, 40, ctx => {
    ctx.fillStyle = '#e8eef0';
    ctx.font = '700 2.6px "Barlow Semi Condensed", sans-serif';
    ctx.fillText('9V DC', 0, -0.7);
    ctx.font = '500 1.1px "Barlow Semi Condensed", sans-serif';
    ctx.fillText('1A, + in the middle', 0, 1.4);
  });
  plug(group);
  tube(group, cable(), 0.36, black);
};
export default shape;
export const route = () => [
  V(0, 0, 0.25),
  ...cable(),
  V(-20, -4.4, 1),
  V(-24, -4.4, 0),
  V(-20, -4.4, -1),
  ...cable().reverse(),
  V(0, 0, -0.25),
];
