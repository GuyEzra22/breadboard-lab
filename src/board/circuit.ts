// The circuit being built, plus the rules for where a part may go.
import type { PartDef, Props } from '../parts/types';
import { hole, holeAt, type Point } from './holes';
import { locate, locName, parsePost, postLoc, postOf } from './locate';

export interface Item {
  id: string;
  /** Part definition id. */
  part: string;
  /** Where each leg is, in the same order as the definition's pins: a hole, or a post on another part (see locate.ts). */
  holes: string[];
  /** Quarter turns, 0 to 3. */
  rot: number;
  props: Props;
}

export interface Circuit {
  id: string;
  name: string;
  items: Item[];
}

export type FindPart = (id: string) => PartDef | undefined;

/** One quarter turn. Matches a +90 degree turn around the vertical axis in 3D. */
export const turn = (p: Point): Point => ({ x: p.z, z: p.x === 0 ? 0 : -p.x });
export function turned(p: Point, quarterTurns: number): Point {
  for (let i = 0; i < ((quarterTurns % 4) + 4) % 4; i++) p = turn(p);
  return p;
}

/** Leg positions from the first leg, for a new part. */
export const defaultOffsets = (def: PartDef, rot = 0): Point[] =>
  def.pins.map(p => turned({ x: p.at[0], z: p.at[1] }, rot));

/** Leg positions from the first leg, for a part on the board. */
/** Only for parts with every leg in a hole. */
export function offsetsOf(item: Item): Point[] {
  const pts = item.holes.map(h => hole(h)!);
  return pts.map(p => ({ x: p.x - pts[0]!.x, z: p.z - pts[0]!.z }));
}

export const centre = (pts: Point[]): Point => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  z: pts.reduce((s, p) => s + p.z, 0) / pts.length,
});

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
function bodyRect(def: PartDef, first: Point, rot: number): Rect | undefined {
  if (!def.body) return;
  const c = turned({ x: def.body.cx, z: def.body.cz }, rot);
  const [w, d] = rot % 2 ? [def.body.d, def.body.w] : [def.body.w, def.body.d];
  return {
    x0: first.x + c.x - w / 2,
    x1: first.x + c.x + w / 2,
    z0: first.z + c.z - d / 2,
    z1: first.z + c.z + d / 2,
  };
}
const inside = (r: Rect, p: Point) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

const NO_SOCKET =
  'This plug only fits the round socket on the power supply module. Place the module first.';
/** Finds a free power socket for a part with a plug. */
export function findSocket(
  items: Item[],
  find: FindPart,
  def: PartDef,
): { holes: string[] | null; problem: string | null } {
  let problem = NO_SOCKET;
  for (const i of items) {
    const jacks = find(i.part)?.posts?.filter(p => p.kind === 'jack') ?? [];
    if (jacks.length < def.pins.length) continue;
    const holes = def.pins.map((_, k) => postLoc(i.id, jacks[k]!.id));
    if (!placementProblem(items, find, def, holes, i.rot)) return { holes, problem: null };
    problem = 'The power socket is already in use. Take out the other plug first.';
  }
  return { holes: null, problem };
}

/** Returns why the part can't go there, in plain words, or null if it can. */
export function placementProblem(
  items: Item[],
  find: FindPart,
  def: PartDef,
  holes: (string | undefined)[],
  rot: number,
  ignoreId?: string,
): string | null {
  if (def.legs === 'plug' && holes.some(h => !h || postOf(h, items, find)?.post.kind !== 'jack'))
    return NO_SOCKET;
  if (
    holes.length !== def.pins.length ||
    holes.some((h, i) => !h || ((def.pins[i]!.fits ?? 'hole') === 'hole' && !hole(h)))
  )
    return def.pins.length > 2
      ? 'Every leg needs a hole under it.'
      : 'Both legs need a hole under them.';
  if (
    def.pins.some(
      (p, i) => p.fits === 'post' && postOf(holes[i]!, items, find)?.post.kind !== 'post',
    )
  )
    return 'The socket end only slides over a metal pin.';
  const ids = holes as string[];
  if (new Set(ids).size !== ids.length) return 'Two legs can’t share one hole.';
  const pts = ids.map(h => locate(h, items, find)!);

  if (def.reach && pts.length === 2) {
    const d = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.z - pts[0]!.z);
    if (d < def.reach.min) return 'The legs are too close together for this part.';
    if (d > def.reach.max) return 'The legs can’t reach that far. Use a jumper wire.';
  }

  const mine = bodyRect(def, pts[0]!, rot);
  for (const other of items) {
    if (other.id === ignoreId) continue;
    const taken = ids.find(h => other.holes.includes(h));
    if (taken)
      return `${parsePost(taken) ? 'Something is already on' : 'There is already a leg in'} ${locName(taken, items, find)}. ${parsePost(taken) ? 'One pin takes one wire.' : 'One hole takes one leg.'}`;
    const otherDef = find(other.part);
    if (!otherDef) continue;
    const theirs = bodyRect(otherDef, hole(other.holes[0]!) ?? { x: 0, z: 0 }, other.rot);
    if (theirs && pts.some((p, i) => p.y === 0 && !!hole(ids[i]!) && inside(theirs, p)))
      return `The ${otherDef.name.toLowerCase()} covers that hole.`;
    if (
      mine &&
      other.holes.some(h => {
        const at = hole(h);
        return at && inside(mine, at);
      })
    )
      return 'It would sit on top of another part’s legs.';
    if (mine && theirs && overlap(mine, theirs))
      return `It would bump into the ${otherDef.name.toLowerCase()}.`;
  }
  return null;
}

export interface Placement {
  /** Where each leg would be, even when that is not over a hole. */
  points: Point[];
  holes: string[] | null;
  problem: string | null;
}

/** Finds the spot nearest to `first` (the wanted position of the first leg) where the part fits. */
export function findPlacement(
  items: Item[],
  find: FindPart,
  def: PartDef,
  offsets: Point[],
  rot: number,
  first: Point,
  ignoreId?: string,
  search = 2.6,
): Placement {
  const bx = Math.round(first.x);
  const bz = Math.round(first.z - 0.5) + 0.5;
  const at = (x: number, z: number) => offsets.map(o => ({ x: x + o.x, z: z + o.z }));
  const idsAt = (pts: Point[]) => pts.map(p => holeAt(p.x, p.z)?.id);
  const spots: { x: number; z: number; d: number }[] = [];
  const n = Math.ceil(search);
  for (let dx = -n; dx <= n; dx++)
    for (let dz = -n; dz <= n; dz++) {
      const x = bx + dx;
      const z = bz + dz;
      const d = Math.hypot(x - first.x, z - first.z);
      if (d <= search) spots.push({ x, z, d });
    }
  spots.sort((a, b) => a.d - b.d);
  let bestProblem: Placement | undefined;
  for (const s of spots) {
    const points = at(s.x, s.z);
    const ids = idsAt(points);
    const problem = placementProblem(items, find, def, ids, rot, ignoreId);
    if (!problem) return { points, holes: ids as string[], problem: null };
    // Prefer a reason about real holes ("already a leg there") over "not over a hole".
    if (!bestProblem && ids.every(Boolean)) bestProblem = { points, holes: null, problem };
  }
  if (bestProblem) return bestProblem;
  const points = at(bx, bz);
  return {
    points,
    holes: null,
    problem: placementProblem(items, find, def, idsAt(points), rot, ignoreId),
  };
}

/** Turns a placed part to the next quarter turn that fits. Returns null when there is no room. */
export function rotateItem(items: Item[], find: FindPart, item: Item): Item | null {
  const def = find(item.part);
  if (!def) return null;
  const pts = item.holes.map(h => hole(h)!);
  const c = centre(pts);
  const offs = offsetsOf(item);
  for (let q = 1; q <= 3; q++) {
    const turnedOffs = offs.map(o => turned(o, q));
    const oc = centre(turnedOffs);
    const rot = (item.rot + q) % 4;
    const p = findPlacement(
      items,
      find,
      def,
      turnedOffs,
      rot,
      { x: c.x - oc.x, z: c.z - oc.z },
      item.id,
    );
    if (p.holes) return { ...item, holes: p.holes, rot };
  }
  return null;
}

export const newId = () => Math.random().toString(36).slice(2, 10);
export const emptyCircuit = (name: string): Circuit => ({ id: newId(), name, items: [] });
export const countUsed = (c: Circuit, partId: string) =>
  c.items.filter(i => i.part === partId).length;

/** How many more of a part can be placed. Pieces cut from a strip share the strip's quantity. */
export function countLeft(c: Circuit, find: FindPart, def: PartDef, owned: number): number {
  if (!def.cutFrom) return owned - countUsed(c, def.id);
  const { part, pieces, perWhole } = def.cutFrom;
  const used = c.items.reduce((s, i) => {
    const cut = find(i.part)?.cutFrom;
    return s + (cut?.part === part ? cut.pieces : 0);
  }, 0);
  return Math.floor((owned * perWhole - used) / pieces);
}

/** Takes out a part, and everything that was plugged into it. */
export function without(items: Item[], id: string): Item[] {
  const attached = items.filter(i => i.id !== id && i.holes.some(h => parsePost(h)?.item === id));
  return attached.reduce(
    (left, a) => without(left, a.id),
    items.filter(i => i.id !== id),
  );
}
/** True when every leg is in a hole, so the part can be moved or turned as a whole. */
export const isLoose = (item: Item) => item.holes.every(h => !!hole(h));
