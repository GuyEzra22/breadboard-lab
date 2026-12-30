// Two thin legs that hold a small part up above the board.
import type * as THREE from 'three';
import { metal, tube, V } from './build';

const LEG_RADIUS = 0.09;

/** `spread` is how far apart the legs are at the top. */
export function standingLegs(group: THREE.Group, length: number, spread: number, height: number) {
  const middle = length / 2;
  for (const [x, top] of [
    [0, middle - spread / 2],
    [length, middle + spread / 2],
  ] as const)
    tube(
      group,
      [V(x, -1.2, 0), V(x, 0.2, 0), V(top, height - 0.5, 0), V(top, height, 0)],
      LEG_RADIUS,
      metal(),
    );
}

export function standingRoute(length: number, height: number, from: string): THREE.Vector3[] {
  const middle = length / 2;
  const path = [V(0, 0, 0), V(0, 0.2, 0), V(middle, height, 0), V(length, 0.2, 0), V(length, 0, 0)];
  return from === '1' ? path : path.reverse();
}
