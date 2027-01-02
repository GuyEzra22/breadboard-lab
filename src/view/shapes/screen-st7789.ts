// The 2.0" screen GMT020-02, about 36.5 x 60 mm, measured from the shop's photo by the distance between
// its legs. The origin is the leg CS. The screen lies behind its legs.
import * as THREE from 'three';
import { HEIGHT, WIDTH } from '../../sim/screen';
import { add, box, cyl, decal, FONT, gold, mat, metal } from '../build';
import type { LiveState, Shape } from '../shape';

const LEGS = ['CS', 'DC', 'RST', 'SDA', 'SCL', 'VCC', 'GND'];
const SIZE = { w: 14.4, d: 23.6 };
const MIDDLE = { x: 3, z: -10.85 };
const HEADER = 1;
const THICKNESS = 0.6;
const TOP = HEADER + THICKNESS;
const LEGS_Z = -MIDDLE.z;
const HOLE_RADIUS = 0.6;
const HOLES = { x: 6.1, z: 10.8 };

const GLASS = { w: 13.7, d: 18.6, h: 0.75, z: 0.2 };
/** The dots themselves: 30.6 x 40.8 mm. */
const DOTS = { w: 12.05, d: 16.06, z: 1.05 };
/** The light behind the dots also shines through a little where they are black. */
const BLACK_GLOW = 0.018;

function circuitBoard(group: THREE.Object3D) {
  const [w, d] = [SIZE.w / 2, SIZE.d / 2];
  const outline = new THREE.Shape([
    new THREE.Vector2(-w, -d),
    new THREE.Vector2(w, -d),
    new THREE.Vector2(w, d),
    new THREE.Vector2(-w, d),
  ]);
  for (const x of [-HOLES.x, HOLES.x])
    for (const z of [-HOLES.z, HOLES.z])
      outline.holes.push(new THREE.Path().absarc(x, z, HOLE_RADIUS, 0, Math.PI * 2));
  const solid = new THREE.ExtrudeGeometry(outline, { depth: THICKNESS, bevelEnabled: false });
  add(group, solid, mat('#17191c', { roughness: 0.45 }), 0, TOP, 0).rotation.x = Math.PI / 2;
}

/** The surface that the picture is on. */
function dots(group: THREE.Object3D) {
  const map = new THREE.DataTexture(new Uint8Array(WIDTH * HEIGHT * 4), WIDTH, HEIGHT);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  // The chip counts from the corner that is at the front right here: its flat cable is at the back.
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = -1;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({ map, color: '#000', toneMapped: false });
  material.userData.own = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(DOTS.w, DOTS.d), material);
  mesh.name = 'dots';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, TOP + GLASS.h + 0.02, DOTS.z);
  group.add(mesh);
}

const shape: Shape = group => {
  // Everything is measured from the middle of the black board.
  const board = new THREE.Group();
  board.position.set(MIDDLE.x, 0, MIDDLE.z);
  group.add(board);

  circuitBoard(board);
  box(board, 6.96, HEADER, 0.96, mat('#1b1d20', { roughness: 0.6 }), 0, HEADER / 2, LEGS_Z);
  LEGS.forEach((_, x) => {
    cyl(board, 0.34, 0.03, gold(), x - MIDDLE.x, TOP + 0.01, LEGS_Z);
    cyl(board, 0.2, 0.3, metal(), x - MIDDLE.x, TOP + 0.1, LEGS_Z);
    box(board, 0.24, 3.4, 0.24, gold(), x - MIDDLE.x, TOP - 1.6, LEGS_Z);
  });

  box(board, GLASS.w, GLASS.h - 0.1, GLASS.d, mat('#d9dcde'), 0, TOP + GLASS.h / 2 - 0.05, GLASS.z);
  const glass = mat('#050607', { roughness: 0.12 });
  box(board, GLASS.w - 0.35, 0.1, GLASS.d - 0.35, glass, 0, TOP + GLASS.h - 0.04, GLASS.z);
  // The flat cable that goes around the edge, to the back of the board.
  box(board, 8.4, 0.12, 1.5, mat('#3a2c1a', { roughness: 0.4 }), 0, TOP + 0.08, -9.7);
  dots(board);

  decal(board, SIZE.w, 1, 0, TOP + 0.02, LEGS_Z - 0.85, 60, ctx => {
    ctx.fillStyle = '#f2f5f5';
    ctx.font = `600 0.42px ${FONT}`;
    LEGS.forEach((name, x) => ctx.fillText(name, x - MIDDLE.x, 0));
  });
};
export default shape;

export function live(group: THREE.Group, { reading }: LiveState) {
  const { material } = group.getObjectByName('dots') as THREE.Mesh;
  const { map, color } = material as THREE.MeshBasicMaterial;
  const { data } = map!.image as { data: Uint8Array };
  const light = reading?.light ?? 0;
  const picture = reading?.picture;
  color.setScalar(light);
  const shown = `${picture?.version}`;
  if (group.userData.shown === shown) return;
  group.userData.shown = shown;
  if (picture) picture.draw(data);
  else data.fill(255 * BLACK_GLOW ** (1 / 2.2));
  map!.needsUpdate = true;
}
