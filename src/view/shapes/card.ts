import { box, decal, fitText, mat, metal } from '../build';
import type { Shape } from '../shape';

// A small circuit board that stands on one row of legs.
const GAP = 0.6;
const HEIGHT = 2.6;
const THICKNESS = 0.4;

const shape: Shape = (group, { options }) => {
  const legs = options.perSide as number;
  const middle = (legs - 1) / 2;
  const width = legs - 0.1;
  box(group, width, HEIGHT, THICKNESS, mat('#23607d'), middle, GAP + HEIGHT / 2, 0);
  for (let i = 0; i < legs; i++) box(group, 0.2, GAP + 1.6, 0.2, metal(), i, (GAP - 0.8) / 2, 0);

  const front = THICKNESS / 2 + 0.01;
  const print = decal(group, width - 0.2, 1.2, middle, GAP + HEIGHT / 2, front, 96, ctx => {
    ctx.fillStyle = '#eef6f8';
    fitText(ctx, options.print as string, 0.7, width - 0.4);
  });
  print.rotation.x = 0;
};
export default shape;
