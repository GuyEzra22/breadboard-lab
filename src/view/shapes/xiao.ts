// Seeed's XIAO ESP32S3 on header pins: 21 x 17.8 mm. The origin is the leg D0, with the USB socket on the left.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONTROLLER_LIGHT } from '../../sim/led-light';
import { add, box, cyl, decal, FONT, gold, mat, metal, tube, V } from '../build';
import type { LiveState, Place, Shape, ShapeInput } from '../shape';

const LENGTH = 8.27;
const WIDTH = 7;
const MIDDLE = { x: 3, z: -3 };
const ROWS_APART = 6;
const HEADER = 1;
const THICKNESS = 0.45;
const TOP = HEADER + THICKNESS;
const FRONT_NAMES = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'];
const BACK_NAMES = ['5V', 'GND', '3V3', 'D10', 'D9', 'D8', 'D7'];
/** The small parts next to the USB socket. */
const FRONT_EDGE = -0.95;
const BACK_EDGE = -5.05;

const SOCKET = { left: -1.9, height: TOP + 0.55 };

function circuitBoard(group: THREE.Group) {
  const r = 0.75;
  const [w, d] = [LENGTH / 2, WIDTH / 2];
  const outline = new THREE.Shape()
    .moveTo(-w + r, -d)
    .lineTo(w - r, -d)
    .absarc(w - r, -d + r, r, -Math.PI / 2, 0, false)
    .lineTo(w, d - r)
    .absarc(w - r, d - r, r, 0, Math.PI / 2, false)
    .lineTo(-w + r, d)
    .absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false)
    .lineTo(-w, -d + r)
    .absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5, false);
  const solid = new THREE.ExtrudeGeometry(outline, { depth: THICKNESS, bevelEnabled: false });
  const board = mat('#17191c', { roughness: 0.45 });
  add(group, solid, board, MIDDLE.x, TOP, MIDDLE.z).rotation.x = Math.PI / 2;
}

function legs(group: THREE.Group) {
  const black = mat('#1b1d20', { roughness: 0.6 });
  for (const z of [0, -ROWS_APART]) {
    box(group, 6.96, HEADER, 0.96, black, MIDDLE.x, HEADER / 2, z);
    for (let x = 0; x < 7; x++) {
      cyl(group, 0.3, 0.03, gold(), x, TOP + 0.01, z);
      box(group, 0.24, 3.4, 0.24, gold(), x, TOP - 1.45, z);
    }
  }
}

function button(group: THREE.Group, z: number) {
  box(group, 0.75, 0.22, 0.55, metal(), -0.5, TOP + 0.11, z);
  return cyl(group, 0.17, 0.12, mat('#33373b'), -0.5, TOP + 0.27, z);
}

function cable(group: THREE.Group) {
  const black = mat('#24282c', { roughness: 0.6 });
  const { left, height } = SOCKET;
  add(group, new RoundedBoxGeometry(3.2, 1.7, 4.2, 3, 0.35), black, left - 1.8, height, MIDDLE.z);
  // It leaves over the back edge, which is just as far away from every column.
  const path = [
    V(left - 3.3, height, MIDDLE.z),
    V(left - 4.8, height + 0.5, MIDDLE.z - 0.6),
    V(left - 5.8, height + 1.4, MIDDLE.z - 4),
    V(left - 5.9, height + 0.9, MIDDLE.z - 10),
    V(left - 5.9, -2.6, MIDDLE.z - 15),
    V(left - 7, -2.9, MIDDLE.z - 24),
    V(left - 12, -2.9, MIDDLE.z - 34),
  ];
  tube(group, path, 0.42, black).userData.isCable = true;
}

const shape: Shape = (group, { props }) => {
  circuitBoard(group);
  legs(group);

  const socket = add(
    group,
    new RoundedBoxGeometry(3, 1.25, 3.5, 4, 0.5),
    metal(),
    SOCKET.left + 1.5,
    SOCKET.height,
    MIDDLE.z,
  );
  socket.userData.action = 'usb';
  if (props.usb) cable(group);
  else box(group, 0.04, 0.6, 2.6, mat('#08090a'), SOCKET.left - 0.01, SOCKET.height, MIDDLE.z);

  button(group, FRONT_EDGE).userData.action = 'reset';
  button(group, BACK_EDGE);
  box(group, 0.3, 0.16, 0.45, mat('#d9d3b8'), 0.4, TOP + 0.08, FRONT_EDGE);
  const light = new THREE.MeshStandardMaterial({
    color: '#ffc21a',
    emissive: '#ffb000',
    emissiveIntensity: 0,
  });
  light.userData.own = true;
  box(group, 0.3, 0.16, 0.45, light, 0.4, TOP + 0.08, BACK_EDGE).name = 'lens';

  box(group, 4.15, 0.7, 4.3, metal(), 3.6, TOP + 0.35, MIDDLE.z);
  cyl(group, 0.42, 0.25, gold(), 6.4, TOP + 0.12, -1.35);
  box(group, 0.95, 0.3, 2.6, mat('#2b2e31'), 6.4, TOP + 0.15, -3.85);

  decal(group, 3.9, 4, 3.6, TOP + 0.715, MIDDLE.z, 90, ctx => {
    ctx.fillStyle = '#3a4044';
    ctx.font = `700 0.72px ${FONT}`;
    ctx.fillText('XIAO', 0, -0.4);
    ctx.font = `500 0.5px ${FONT}`;
    ctx.fillText('ESP32S3', 0, 0.35);
  });
  decal(group, LENGTH, WIDTH, MIDDLE.x, TOP + 0.02, MIDDLE.z, 90, ctx => {
    ctx.fillStyle = '#f2f5f5';
    ctx.font = `600 0.36px ${FONT}`;
    FRONT_NAMES.forEach((name, x) => ctx.fillText(name, x - MIDDLE.x, 2.5));
    BACK_NAMES.forEach((name, x) => ctx.fillText(name, x - MIDDLE.x, -2.5));
    ctx.fillText('R', -3.8, 2.05);
    ctx.fillText('B', -3.8, -2.05);
  });
};
export default shape;

export function live(group: THREE.Group, { reading }: LiveState) {
  const lens = group.getObjectByName('lens') as THREE.Mesh;
  (lens.material as THREE.MeshStandardMaterial).emissiveIntensity =
    (3 * (reading?.light ?? 0)) / CONTROLLER_LIGHT;
}
export function route(_: ShapeInput, from: string, to: string, at: Place): THREE.Vector3[] {
  return [at(from), at(from).setY(TOP + 0.9), at(to).setY(TOP + 0.9), at(to)];
}
