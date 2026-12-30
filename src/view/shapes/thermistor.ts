import * as THREE from 'three';
import { add, mat } from '../build';
import type { Shape, ShapeInput } from '../shape';
import { standingLegs, standingRoute } from '../standing-legs';

const HEIGHT = 2.5;

const shape: Shape = (group, { length }) => {
  standingLegs(group, length, 0.5, HEIGHT);
  const black = mat('#17181a', { roughness: 0.3 });
  const bead = add(group, new THREE.SphereGeometry(0.6, 32, 20), black, length / 2, HEIGHT + 0.3);
  bead.scale.set(1, 1.15, 0.75);
};
export default shape;

export const route = ({ length }: ShapeInput, from: string) =>
  standingRoute(length, HEIGHT + 0.3, from);
