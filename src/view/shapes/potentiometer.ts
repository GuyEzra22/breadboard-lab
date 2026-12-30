import { box, cyl, mat, metal, V } from '../build';
import type { Place, Shape, ShapeInput } from '../shape';

// Bourns 3296W: 9.5 by 4.8 mm, 10 mm tall, with a 2.3 mm screw on top near leg 1.
const BODY = { width: 3.75, height: 3.95, depth: 1.9 };
const GAP = 0.15;
const TOP = GAP + BODY.height;
const SCREW = { x: -0.4, z: 0.4, radius: 0.45, height: 0.5 };
const TURNS = 25;

const shape: Shape = (group, { props }) => {
  const blue = mat('#1f62c4', { roughness: 0.45 });
  box(group, BODY.width, BODY.height, BODY.depth, blue, 1, GAP + BODY.height / 2, 0);
  for (const x of [0, 1, 2]) box(group, 0.2, 1.6, 0.2, metal(), x, -0.5, 0);

  const brass = mat('#c9a13b', { metalness: 0.85, roughness: 0.35 });
  const screwTop = TOP + SCREW.height;
  cyl(group, SCREW.radius, SCREW.height, brass, SCREW.x, TOP + SCREW.height / 2, SCREW.z);
  const dark = mat('#3a2d0c');
  const slot = box(group, 0.8, 0.03, 0.14, dark, SCREW.x, screwTop, SCREW.z);
  slot.rotation.y = -((props.turned as number) / 100) * TURNS * Math.PI * 2;
};
export default shape;

export const route = (_: ShapeInput, from: string, to: string, at: Place) => [
  at(from),
  at(from).add(V(0, 1.6, 0)),
  at(to).add(V(0, 1.6, 0)),
  at(to),
];
