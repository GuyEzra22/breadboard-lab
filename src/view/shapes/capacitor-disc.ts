import * as THREE from 'three';
import { add, decal, FONT, mat } from '../build';
import type { Shape, ShapeInput } from '../shape';
import { standingLegs, standingRoute } from '../standing-legs';

const RADIUS = 0.95;
const THICKNESS = 0.6;
const HEIGHT = 1.9;

const shape: Shape = (group, { length, options }) => {
  const middle = length / 2;
  standingLegs(group, length, 0.8, HEIGHT - 0.6);
  const paint = mat('#d08a3e', { roughness: 0.45 });
  const disc = add(group, new THREE.SphereGeometry(RADIUS, 32, 20), paint, middle, HEIGHT);
  disc.scale.z = THICKNESS / 2 / RADIUS;

  const print = decal(group, 1.4, 0.8, middle, HEIGHT, THICKNESS / 2 + 0.01, 96, ctx => {
    ctx.fillStyle = '#2b1a08';
    ctx.font = `600 0.6px ${FONT}`;
    ctx.fillText(options.print as string, 0, 0);
  });
  print.rotation.x = 0;
};
export default shape;

export const route = ({ length }: ShapeInput, from: string) => standingRoute(length, HEIGHT, from);
