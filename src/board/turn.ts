// How something lies in space, as a quaternion: four numbers that describe any turn without jumps.
import type { FindPart, Item } from './circuit';

export type Turn = readonly [x: number, y: number, z: number, w: number];
export type Direction = readonly [x: number, y: number, z: number];

/** Not turned at all. */
export const FLAT: Turn = [0, 0, 0, 1];
const X: Direction = [1, 0, 0];
const Y: Direction = [0, 1, 0];
const Z: Direction = [0, 0, 1];
export const DEGREES = 180 / Math.PI;

export function around([x, y, z]: Direction, degrees: number): Turn {
  const half = degrees / DEGREES / 2;
  const size = Math.sin(half);
  return [x * size, y * size, z * size, Math.cos(half)];
}
/** The second turn, and then the first one on top of it. */
export function combine([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn {
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
export const inverse = ([x, y, z, w]: Turn): Turn => [-x, -y, -z, w];

export function turned(turn: Turn, [x, y, z]: Direction): Direction {
  const [a, b, c] = combine(combine(turn, [x, y, z, 0]), inverse(turn));
  return [a, b, c];
}

/** A share of the way from one turn to another, the short way round. */
export function between(from: Turn, to: Turn, share: number): Turn {
  const sign = from.reduce((sum, value, i) => sum + value * to[i]!, 0) < 0 ? -1 : 1;
  const [x, y, z, w] = from.map((value, i) => value + (sign * to[i]! - value) * share) as [...Turn];
  const size = Math.hypot(x, y, z, w);
  return [x / size, y / size, z / size, w / size];
}

/** In degrees: first around X, then around Y, then around Z, which points up. */
export const fromAngles = ([x, y, z]: Direction): Turn =>
  combine(around(Z, z), combine(around(Y, y), around(X, x)));

export function toAngles(turn: Turn): Direction {
  const front = turned(turn, X);
  const up = turned(inverse(turn), Z);
  const angles = [
    Math.atan2(up[1], up[2]),
    -Math.asin(Math.max(-1, Math.min(1, front[2]))),
    Math.atan2(front[1], front[0]),
  ];
  return angles.map(angle => angle * DEGREES) as [...Direction];
}

/** Where the X, Y and Z of an item point, while the board lies flat. */
export const axesOf = ({ rot }: Item, axes: Turn = FLAT) => combine(around(Y, rot * 90), axes);

/** The axes of the first item that feels how the board is held, or null when nothing does. */
export function feltAxes(items: Item[], find: FindPart): Turn | null {
  for (const item of items) {
    const axes = find(item.part)?.axes;
    if (axes) return axesOf(item, axes);
  }
  return null;
}
