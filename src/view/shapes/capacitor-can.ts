import * as THREE from 'three';
import { add, cyl, decal, FONT, mat, metal } from '../build';
import type { Shape, ShapeInput } from '../shape';
import { standingLegs, standingRoute } from '../standing-legs';

const MM = 1 / 2.54;
const GAP = 0.6;
const SLEEVE = '#1c2b4a';
const STRIPE = '#d5dbe2';
/** How wide the stripe is, as an angle. It faces the short leg. */
const STRIPE_ANGLE = 0.9;

const shape: Shape = (group, { length, options }) => {
  const radius = ((options.diameter as number) * MM) / 2;
  const height = (options.height as number) * MM;
  const middle = length / 2;
  const center = GAP + height / 2;
  const top = GAP + height;
  standingLegs(group, length, radius * 0.9, GAP + 0.1);

  cyl(group, radius, height, mat(SLEEVE, { roughness: 0.35 }), middle, center, 0);
  cyl(group, radius * 0.8, 0.04, metal(), middle, top, 0);
  const stripe = new THREE.CylinderGeometry(
    radius * 1.01,
    radius * 1.01,
    height * 0.98,
    16,
    1,
    true,
    (Math.PI - STRIPE_ANGLE) / 2,
    STRIPE_ANGLE,
  );
  add(group, stripe, mat(STRIPE, { roughness: 0.5 }), middle, center, 0);
  decal(group, 2 * radius, 2 * radius, middle, top + 0.05, 0, 96, ctx => {
    ctx.scale(radius, radius);
    drawStripeEnd(ctx);
  });
};
export default shape;

/** The stripe and a − on top, because the board is mostly seen from above. */
function drawStripeEnd(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = STRIPE;
  ctx.beginPath();
  ctx.arc(0, 0, 1, -0.75, 0.75);
  ctx.fill();
  ctx.fillStyle = SLEEVE;
  ctx.font = `700 0.5px ${FONT}`;
  ctx.fillText('−', 0.87, 0);
}

export const route = ({ length, options }: ShapeInput, from: string) =>
  standingRoute(length, GAP + (options.height as number) * MM, from);
