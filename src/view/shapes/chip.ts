import * as THREE from 'three';
import { add, box, decal, fitText, mat, metal } from '../build';
import type { Shape } from '../shape';

// A DIP package: two rows of legs, 3 hole pitches apart.
const ROWS_APART = 3;
const WIDTH = 2.5;
const HEIGHT = 1.3;
const GAP = 0.25;
const TOP = GAP + HEIGHT;

const shape: Shape = (group, { options }) => {
  const perSide = options.perSide as number;
  const plastic = mat('#1b1d20', { roughness: 0.6 });
  const middle = (perSide - 1) / 2;
  const length = perSide - 0.15;
  box(group, length, HEIGHT, WIDTH, plastic, middle, GAP + HEIGHT / 2, -ROWS_APART / 2);

  for (let i = 0; i < perSide; i++)
    for (const side of [0, -1]) {
      const z = side * ROWS_APART;
      const inward = side ? 0.2 : -0.2;
      box(group, 0.55, 0.12, 0.5, metal(), i, GAP + HEIGHT / 2, z + inward);
      box(group, 0.55, HEIGHT / 2 + GAP, 0.12, metal(), i, (HEIGHT / 2 + GAP) / 2, z);
      box(group, 0.2, 1.3, 0.12, metal(), i, -0.6, z);
    }

  const left = middle - length / 2;
  const dent = mat('#08090a', { roughness: 0.9 });
  if (options.dot)
    add(group, new THREE.CircleGeometry(0.16, 24), dent, left + 0.4, TOP + 0.01, -0.65).rotation.x =
      -Math.PI / 2;
  else {
    const notch = add(
      group,
      new THREE.CircleGeometry(0.36, 24, -Math.PI / 2, Math.PI),
      dent,
      left,
      TOP + 0.01,
      -ROWS_APART / 2,
    );
    notch.rotation.x = -Math.PI / 2;
  }
  decal(group, length - 0.8, 1, middle + 0.2, TOP + 0.015, -ROWS_APART / 2, 128, ctx => {
    ctx.fillStyle = '#c4cacd';
    fitText(ctx, options.print as string, 0.72, length - 0.9);
  });
};
export default shape;
