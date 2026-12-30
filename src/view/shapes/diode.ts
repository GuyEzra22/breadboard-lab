import { cyl, mat, metal, tube, V } from '../build';
import type { Shape, ShapeInput } from '../shape';

// DO-41 package: a body of about 5 by 2.5 mm, with legs 0.8 mm thick.
const BODY_LENGTH = 1.95;
const BODY_RADIUS = 0.5;
const LEG_RADIUS = 0.15;
const HEIGHT = 0.65;

const shape: Shape = (group, { length }) => {
  const middle = length / 2;
  tube(
    group,
    [
      V(0, -1.2, 0),
      V(0, 0.3, 0),
      V(0.1, 0.55, 0),
      V(0.4, HEIGHT, 0),
      V(length - 0.4, HEIGHT, 0),
      V(length - 0.1, 0.55, 0),
      V(length, 0.3, 0),
      V(length, -1.2, 0),
    ],
    LEG_RADIUS,
    metal(),
  );
  const black = mat('#17181a', { roughness: 0.45 });
  cyl(group, BODY_RADIUS, BODY_LENGTH, black, middle, HEIGHT, 0, 'x');
  const silver = mat('#cfd3d6', { roughness: 0.4 });
  const stripeAt = middle + BODY_LENGTH / 2 - 0.35;
  cyl(group, BODY_RADIUS + 0.012, 0.3, silver, stripeAt, HEIGHT, 0, 'x');
};
export default shape;

export function route({ length }: ShapeInput, from: string) {
  const path = [V(0, 0, 0), V(0, HEIGHT, 0), V(length, HEIGHT, 0), V(length, 0, 0)];
  return from === '+' ? path : path.reverse();
}
