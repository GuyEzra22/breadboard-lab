import * as THREE from 'three';
import { add, box, decal, FONT, mat, metal, V } from '../build';
import type { Place, Shape, ShapeInput } from '../shape';

// TO-92 package: about 4.7 mm wide and tall, with a flat front.
const RADIUS = 0.95;
const FLAT = 0.52;
const HEIGHT = 1.85;
const GAP = 1.1;

const shape: Shape = group => {
  const outline = new THREE.Shape();
  const corner = Math.asin(FLAT / RADIUS);
  outline.absarc(0, 0, RADIUS, -corner, Math.PI + corner, false);
  outline.closePath();
  const body = add(
    group,
    new THREE.ExtrudeGeometry(outline, { depth: HEIGHT, bevelEnabled: false, curveSegments: 32 }),
    mat('#1b1d20', { roughness: 0.55 }),
    1,
    GAP,
    0,
  );
  body.rotation.x = -Math.PI / 2;
  for (const x of [0, 1, 2]) {
    box(group, 0.18, 1.2 + GAP, 0.16, metal(), x, (GAP - 1.2) / 2, 0);
  }
  const print = decal(group, 1.5, 1.1, 1, GAP + HEIGHT / 2, FLAT + 0.01, 128, ctx => {
    ctx.fillStyle = '#c4cacd';
    ctx.font = `600 0.46px ${FONT}`;
    ctx.fillText('PN', 0, -0.24);
    ctx.fillText('2222', 0, 0.24);
  });
  print.rotation.x = 0;
};
export default shape;

export const route = (_: ShapeInput, from: string, to: string, at: Place) => {
  const inside = GAP + 0.6;
  return [at(from), V(at(from).x, inside, 0), V(at(to).x, inside, 0), at(to)];
};
