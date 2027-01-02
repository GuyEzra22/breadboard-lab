// The blue GY-521 board: 21 x 16 mm. The origin is the leg VCC, and the board lies behind its legs.
import * as THREE from 'three';
import { CONTROLLER_LIGHT } from '../../sim/led-light';
import { add, box, cyl, decal, FONT, gold, mat, metal } from '../build';
import type { LiveState, Shape } from '../shape';

const LEGS = ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'];
const LENGTH = 8.3;
const WIDTH = 6.5;
const MIDDLE = { x: 3.5, z: -2.55 };
const HEADER = 1;
const THICKNESS = 0.45;
const TOP = HEADER + THICKNESS;
const HOLE_RADIUS = 0.6;
const HOLES = [-0.05, 7.05];
const HOLES_Z = -4.9;

function circuitBoard(group: THREE.Object3D) {
  const [w, d] = [LENGTH / 2, WIDTH / 2];
  const outline = new THREE.Shape([
    new THREE.Vector2(-w, -d),
    new THREE.Vector2(w, -d),
    new THREE.Vector2(w, d),
    new THREE.Vector2(-w, d),
  ]);
  for (const x of HOLES)
    outline.holes.push(
      new THREE.Path().absarc(x - MIDDLE.x, HOLES_Z - MIDDLE.z, HOLE_RADIUS, 0, Math.PI * 2),
    );
  const solid = new THREE.ExtrudeGeometry(outline, { depth: THICKNESS, bevelEnabled: false });
  add(group, solid, mat('#1b4f9c', { roughness: 0.4 }), 0, TOP, 0).rotation.x = Math.PI / 2;
}

/** A tiny part with a metal end on both sides. */
function small(group: THREE.Object3D, color: string, x: number, z: number) {
  box(group, 0.32, 0.18, 0.62, metal(), x - MIDDLE.x, TOP + 0.09, z - MIDDLE.z);
  box(group, 0.34, 0.2, 0.34, mat(color), x - MIDDLE.x, TOP + 0.1, z - MIDDLE.z);
}

const shape: Shape = group => {
  // Everything is measured from the middle of the blue board.
  const board = new THREE.Group();
  board.position.set(MIDDLE.x, 0, MIDDLE.z);
  group.add(board);

  circuitBoard(board);
  const black = mat('#1b1d20', { roughness: 0.6 });
  box(board, 7.96, HEADER, 0.96, black, 0, HEADER / 2, -MIDDLE.z);
  LEGS.forEach((_, x) => {
    cyl(board, 0.34, 0.03, gold(), x - MIDDLE.x, TOP + 0.01, -MIDDLE.z);
    box(board, 0.24, 3.4, 0.24, gold(), x - MIDDLE.x, TOP - 1.45, -MIDDLE.z);
  });

  box(board, 1.65, 0.35, 1.65, mat('#22262a', { roughness: 0.5 }), -0.3, TOP + 0.2, -0.35);
  box(board, 1.95, 0.06, 1.3, metal(), -0.3, TOP + 0.05, -0.35);
  box(board, 1.3, 0.06, 1.95, metal(), -0.3, TOP + 0.05, -0.35);
  box(board, 0.65, 0.42, 1.15, black, 0.35 - MIDDLE.x, TOP + 0.21, 0.1);
  box(board, 1.35, 0.6, 0.75, mat('#d99a2b', { roughness: 0.5 }), -0.1, TOP + 0.3, -2.45);
  const places: [color: string, x: number, z: number][] = [
    ['#a5764f', 1.1, -2.6],
    ['#17191c', 1.6, -2.6],
    ['#17191c', 2.1, -2.6],
    ['#a5764f', 1.4, -4.2],
    ['#a5764f', 1.9, -4.2],
    ['#a5764f', 4.9, -2.5],
    ['#17191c', 5.4, -2.5],
    ['#a5764f', 4.9, -3.9],
    ['#17191c', 5.4, -3.9],
  ];
  for (const [color, x, z] of places) small(board, color, x, z);

  const light = new THREE.MeshStandardMaterial({
    color: '#d5f5dc',
    emissive: '#2bff6a',
    emissiveIntensity: 0,
  });
  light.userData.own = true;
  box(board, 0.32, 0.2, 0.55, light, 5.95 - MIDDLE.x, TOP + 0.1, -2.5 - MIDDLE.z).name = 'lens';

  decal(board, LENGTH, WIDTH, 0, TOP + 0.02, 0, 90, ctx => {
    ctx.fillStyle = '#f2f5f5';
    ctx.strokeStyle = '#f2f5f5';
    ctx.lineWidth = 0.07;
    ctx.font = `600 0.42px ${FONT}`;
    LEGS.forEach((name, x) => ctx.fillText(name, x - MIDDLE.x, 1.75));
    // Where the two axes point.
    arrow(ctx, 3.3, -0.3, 0, -1.1);
    ctx.fillText('X', 3.7, -1.2);
    arrow(ctx, 3.3, -0.3, -0.9, 0);
    ctx.fillText('Y', 2.35, 0.1);
  });
};
export default shape;

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number) {
  const [sideX, sideY] = [Math.sign(dy) * 0.16, Math.sign(dx) * 0.16];
  const [backX, backY] = [Math.sign(dx) * 0.22, Math.sign(dy) * 0.22];
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx, y + dy);
  ctx.moveTo(x + dx - backX + sideX, y + dy - backY + sideY);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x + dx - backX - sideX, y + dy - backY - sideY);
  ctx.stroke();
}

export function live(group: THREE.Group, { reading }: LiveState) {
  const lens = group.getObjectByName('lens') as THREE.Mesh;
  (lens.material as THREE.MeshStandardMaterial).emissiveIntensity =
    (3 * (reading?.light ?? 0)) / CONTROLLER_LIGHT;
}
