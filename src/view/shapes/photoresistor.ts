import { cyl, decal, mat } from '../build';
import type { Shape, ShapeInput } from '../shape';
import { standingLegs, standingRoute } from '../standing-legs';

// A disc of about 5 mm, with the zigzag of light-sensitive material on top.
const RADIUS = 1;
const THICKNESS = 0.7;
const HEIGHT = 1.9;

const shape: Shape = (group, { length }) => {
  const middle = length / 2;
  standingLegs(group, length, 1.3, HEIGHT);
  const ceramic = mat('#e8d3b4', { roughness: 0.4 });
  cyl(group, RADIUS, THICKNESS, ceramic, middle, HEIGHT + THICKNESS / 2, 0);
  const top = HEIGHT + THICKNESS + 0.01;
  decal(group, 2 * RADIUS, 2 * RADIUS, middle, top, 0, 128, drawZigzag);
};
export default shape;

function drawZigzag(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#c9ced2';
  ctx.beginPath();
  ctx.arc(0, 0, 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a8331f';
  ctx.lineWidth = 0.13;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  for (let line = 0; line < 6; line++) {
    const y = -0.6 + line * 0.24;
    const side = line % 2 ? -1 : 1;
    ctx.lineTo(-0.5 * side, y);
    ctx.lineTo(0.5 * side, y);
  }
  ctx.stroke();
}

export const route = ({ length }: ShapeInput, from: string) =>
  standingRoute(length, HEIGHT + THICKNESS, from);
