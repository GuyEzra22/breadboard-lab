// The 830-hole breadboard: where every hole is, and which holes are joined inside.
// Units: 1 = one hole pitch (2.54 mm). x runs along the board, z points to the front.

export interface Point {
  x: number;
  z: number;
}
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
/** Rail ids: F = front, B = back. */
export const RAIL_Z: Record<string, number> = { 'F+': 8.5, 'F-': 9.5, 'B-': -8.5, 'B+': -9.5 };

export const columnX = (c: number) => c - 32;
export const railX = (n: number) => -30 + n + Math.floor((n - 1) / 5);

const all: Hole[] = [];
for (let c = 1; c <= COLUMNS; c++)
  for (const [row, z] of Object.entries(ROW_Z)) all.push({ id: `${row}${c}`, x: columnX(c), z });
for (let n = 1; n <= RAIL_HOLES; n++)
  for (const [rail, z] of Object.entries(RAIL_Z)) all.push({ id: `${rail}${n}`, x: railX(n), z });

export const HOLES: readonly Hole[] = all;
const byId = new Map(all.map(h => [h.id, h]));
const byPos = new Map(all.map(h => [`${h.x},${h.z}`, h]));

export const hole = (id: string) => byId.get(id);
export const holeAt = (x: number, z: number) => byPos.get(`${x},${z}`);

export function nearestHole(p: Point, maxDistance = 0.75): Hole | undefined {
  const x = Math.round(p.x);
  const z = Math.round(p.z - 0.5) + 0.5;
  let best: Hole | undefined;
  let bestD = maxDistance;
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      const h = holeAt(x + dx, z + dz);
      if (!h) continue;
      const d = Math.hypot(h.x - p.x, h.z - p.z);
      if (d <= bestD) {
        best = h;
        bestD = d;
      }
    }
  return best;
}

/** The metal strip under a hole. Holes with the same strip name are joined. */
export function stripOf(id: string, splitRails = false): string {
  const rail = /^([FB][+-])(\d+)$/.exec(id);
  if (rail)
    return splitRails ? `${rail[1]}:${+rail[2]! <= RAIL_HOLES / 2 ? 'left' : 'right'}` : rail[1]!;
  const m = /^([a-j])(\d+)$/.exec(id);
  if (!m) throw new Error(`Not a hole: ${id}`);
  return `${m[1]! <= 'e' ? 'a-e' : 'f-j'}:${m[2]}`;
}

export function joinedHoles(id: string, splitRails = false): Hole[] {
  const strip = stripOf(id, splitRails);
  return all.filter(h => stripOf(h.id, splitRails) === strip);
}

/** Plain-word name, e.g. "a15" or "front + rail, hole 3". */
export function holeName(id: string): string {
  const rail = /^([FB])([+-])(\d+)$/.exec(id);
  if (!rail) return id;
  return `${rail[1] === 'F' ? 'front' : 'back'} ${rail[2] === '+' ? '+' : '−'} rail, hole ${rail[3]}`;
}
