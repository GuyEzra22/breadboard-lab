// The 830-hole breadboard: where every hole is, and which holes are joined inside.
// Units: 1 = one hole pitch (2.54 mm).
import { distance, type Point } from './geometry';

export interface Hole extends Point {
  id: string;
}

export const COLUMNS = 63;
export const RAIL_HOLES = 50;

/** z position of each lettered row. Row a is nearest the front. */
export const ROW_Z: Record<string, number> = {
  a: 5.5,
  b: 4.5,
  c: 3.5,
  d: 2.5,
  e: 1.5,
  f: -1.5,
  g: -2.5,
  h: -3.5,
  i: -4.5,
  j: -5.5,
};
/** z position of each rail. F = front, B = back. */
export const RAIL_Z: Record<string, number> = { 'F+': 8.5, 'F-': 9.5, 'B-': -8.5, 'B+': -9.5 };

export const columnX = (column: number) => column - 32;
/** Rail holes come in groups of 5 with a gap of one hole between groups. */
export const railX = (index: number) => -30 + index + Math.floor((index - 1) / 5);

export const HOLES: readonly Hole[] = [
  ...Array.from({ length: COLUMNS }, (_, i) => i + 1).flatMap(column =>
    Object.entries(ROW_Z).map(([row, z]) => ({ id: `${row}${column}`, x: columnX(column), z })),
  ),
  ...Array.from({ length: RAIL_HOLES }, (_, i) => i + 1).flatMap(index =>
    Object.entries(RAIL_Z).map(([rail, z]) => ({ id: `${rail}${index}`, x: railX(index), z })),
  ),
];
const holesById = new Map(HOLES.map(spot => [spot.id, spot]));
const holesByPosition = new Map(HOLES.map(spot => [`${spot.x},${spot.z}`, spot]));

export const hole = (id: string) => holesById.get(id);
export const holeAt = (x: number, z: number) => holesByPosition.get(`${x},${z}`);
export const isRail = (id: string) => /^[FB][+-]/.test(id);

/** Snaps to the grid the holes are on. Rows sit at half steps. */
export const snapToGrid = ({ x, z }: Point): Point => ({
  x: Math.round(x),
  z: Math.round(z - 0.5) + 0.5,
});

export function nearestHole(point: Point, maxDistance = 0.75): Hole | undefined {
  const { x, z } = snapToGrid(point);
  let nearest: Hole | undefined;
  for (const dx of [-1, 0, 1])
    for (const dz of [-1, 0, 1]) {
      const candidate = holeAt(x + dx, z + dz);
      if (!candidate || distance(candidate, point) > maxDistance) continue;
      if (!nearest || distance(candidate, point) < distance(nearest, point)) nearest = candidate;
    }
  return nearest;
}

/** The metal strip under a hole. Holes with the same strip name are joined. */
export function stripOf(id: string, splitRails = false): string {
  const rail = /^([FB][+-])(\d+)$/.exec(id);
  if (rail) {
    if (!splitRails) return rail[1]!;
    return `${rail[1]}:${Number(rail[2]) <= RAIL_HOLES / 2 ? 'left' : 'right'}`;
  }
  const main = /^([a-j])(\d+)$/.exec(id);
  if (!main) throw new Error(`Not a hole: ${id}`);
  return `${main[1]! <= 'e' ? 'a-e' : 'f-j'}:${main[2]}`;
}

export function joinedHoles(id: string, splitRails = false): Hole[] {
  const strip = stripOf(id, splitRails);
  return HOLES.filter(spot => stripOf(spot.id, splitRails) === strip);
}

/** "front + rail" for "F+". */
export function railName(rail: string): string {
  const side = rail.startsWith('F') ? 'front' : 'back';
  return `${side} ${rail[1] === '+' ? '+' : '−'} rail`;
}

/** Plain-word name, e.g. "a15" or "front + rail, hole 3". */
export const holeName = (id: string): string =>
  isRail(id) ? `${railName(id)}, hole ${id.slice(2)}` : id;
