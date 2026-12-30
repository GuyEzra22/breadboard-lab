import * as THREE from 'three';
import { add, box, cyl, decal, FONT, mat, metal } from '../build';
import type { LiveState, Shape } from '../shape';

// 12 mm wide and 9.5 mm tall, with legs 7.6 mm apart.
const RADIUS = 2.35;
const HEIGHT = 3.74;
const GAP = 0.1;
const TOP = GAP + HEIGHT;
const MIDDLE = 1.5;

const shape: Shape = (group, { options }) => {
  cyl(group, RADIUS, HEIGHT, mat('#17181a', { roughness: 0.4 }), MIDDLE, GAP + HEIGHT / 2, 0);
  for (const x of [0, 3]) box(group, 0.2, 1.4, 0.2, metal(), x, -0.5, 0);
  if (options.sticker)
    cyl(group, RADIUS * 0.88, 0.03, mat('#eef0ee', { roughness: 0.8 }), MIDDLE, TOP, 0);
  else cyl(group, 0.4, 0.02, mat('#000000'), MIDDLE, TOP, 0);
  if (options.sticker)
    decal(group, 4, 4, MIDDLE, TOP + 0.03, 0, 64, ctx => {
      ctx.fillStyle = '#22282d';
      ctx.font = `600 1px ${FONT}`;
      ctx.fillText('+', -1.35, 0);
    });
};
export default shape;

/** Rings above the buzzer show that it's beeping, also when the sound is off. */
export function live(group: THREE.Group, { reading }: LiveState) {
  let rings = group.getObjectByName('rings');
  if (!rings) {
    if (reading?.sound !== 'beep') return;
    rings = soundRings();
    group.add(rings);
  }
  rings.visible = reading?.sound === 'beep';
}

function soundRings() {
  const rings = new THREE.Group();
  rings.name = 'rings';
  for (const size of [1, 2, 3]) {
    const material = new THREE.MeshBasicMaterial({
      color: '#ffb21a',
      transparent: true,
      opacity: 1 - size * 0.22,
    });
    material.userData.own = true;
    const geometry = new THREE.TorusGeometry(0.5 + size * 0.55, 0.07, 10, 48);
    const ring = add(rings, geometry, material, MIDDLE, TOP + size * 0.75, 0);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = ring.receiveShadow = false;
    // The mouse must reach the buzzer behind them.
    ring.raycast = () => undefined;
  }
  return rings;
}
