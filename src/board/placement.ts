// The rules for where a part may go, and finding a spot that follows them.
import type { PartDef } from '../parts/types';
import type { FindPart, Item } from './circuit';
import { center, distance, shifted, turned, type Point } from './geometry';
import { hole, holeAt, snapToGrid } from './holes';
import { locate, locName, parsePost, postLoc, postOf } from './locate';

/** How far from the wanted position a part may snap, in hole pitches. */
const SNAP_DISTANCE = 2.6;
const NO_SOCKET =
  'This plug only fits the round socket on the power supply module. Place the module first.';

export interface Placement {
  /** Where each leg would be, even when that is not over a hole. */
  points: Point[];
  holes: string[] | null;
  /** Why it can't go there, in plain words. */
  problem: string | null;
}

/** Leg positions from the first leg, for a new part. */
export const defaultOffsets = (def: PartDef): Point[] =>
  def.pins.map(({ at: [x, z] }) => ({ x, z }));

/** Leg positions from the first leg, for a part with every leg in a hole. */
export function offsetsOf(item: Item): Point[] {
  const legs = item.holes.map(id => hole(id)!);
  return shifted(legs, { x: -legs[0]!.x, z: -legs[0]!.z });
}

interface Rect {
  left: number;
  right: number;
  back: number;
  front: number;
}
function bodyRect(def: PartDef, firstLeg: Point, rot: number): Rect | undefined {
  if (!def.body) return;
  const { w, d, cx, cz } = def.body;
  const middle = turned({ x: cx, z: cz }, rot);
  const [width, depth] = rot % 2 ? [d, w] : [w, d];
  return {
    left: firstLeg.x + middle.x - width / 2,
    right: firstLeg.x + middle.x + width / 2,
    back: firstLeg.z + middle.z - depth / 2,
    front: firstLeg.z + middle.z + depth / 2,
  };
}
const isInside = (rect: Rect, { x, z }: Point) =>
  x > rect.left && x < rect.right && z > rect.back && z < rect.front;
const overlap = (a: Rect, b: Rect) =>
  a.left < b.right && b.left < a.right && a.back < b.front && b.back < a.front;

/** Returns why the part can't go there, in plain words, or null if it can. */
export function placementProblem(
  items: Item[],
  find: FindPart,
  def: PartDef,
  holes: (string | undefined)[],
  rot: number,
  ignoreId?: string,
): string | null {
  const problem = fitProblem(items, find, def, holes);
  if (problem) return problem;

  const locs = holes as string[];
  const others = items.filter(item => item.id !== ignoreId);
  return (
    reachProblem(items, find, def, locs) ??
    others
      .map(other => clashProblem(items, find, def, locs, rot, other))
      .find(clash => clash !== null) ??
    null
  );
}

/** Does each leg have the kind of place it needs? */
function fitProblem(
  items: Item[],
  find: FindPart,
  def: PartDef,
  holes: (string | undefined)[],
): string | null {
  const kindAt = (loc: string | undefined) => loc && postOf(loc, items, find)?.post.kind;

  if (def.legs === 'plug' && holes.some(loc => kindAt(loc) !== 'jack')) return NO_SOCKET;

  const everyLegHasPlace =
    holes.length === def.pins.length &&
    def.pins.every((pin, i) => {
      const loc = holes[i];
      return !!loc && ((pin.fits ?? 'hole') !== 'hole' || !!hole(loc));
    });
  if (!everyLegHasPlace)
    return def.pins.length > 2
      ? 'Every leg needs a hole under it.'
      : 'Both legs need a hole under them.';

  if (def.pins.some((pin, i) => pin.fits === 'post' && kindAt(holes[i]) !== 'post'))
    return 'The socket end only slides over a metal pin.';
  if (new Set(holes).size !== holes.length) return 'Two legs can’t share one hole.';
  return null;
}

function reachProblem(items: Item[], find: FindPart, def: PartDef, locs: string[]) {
  if (!def.reach || locs.length !== 2) return null;
  const [first, last] = locs.map(loc => locate(loc, items, find)!);
  const length = distance(first!, last!);
  if (length < def.reach.min) return 'The legs are too close together for this part.';
  if (length > def.reach.max) return 'The legs can’t reach that far. Use a jumper wire.';
  return null;
}

/** Is another part in the way? */
function clashProblem(
  items: Item[],
  find: FindPart,
  def: PartDef,
  locs: string[],
  rot: number,
  other: Item,
): string | null {
  const taken = locs.find(loc => other.holes.includes(loc));
  if (taken) {
    const name = locName(taken, items, find);
    return parsePost(taken)
      ? `Something is already on ${name}. One pin takes one wire.`
      : `There is already a leg in ${name}. One hole takes one leg.`;
  }

  const otherDef = find(other.part);
  if (!otherDef) return null;
  const legsInHoles = (ids: string[]) => ids.flatMap(id => hole(id) ?? []);
  const firstLeg = locate(locs[0]!, items, find)!;
  const body = bodyRect(def, firstLeg, rot);
  const otherBody = bodyRect(otherDef, hole(other.holes[0]!) ?? { x: 0, z: 0 }, other.rot);
  const otherName = otherDef.name.toLowerCase();

  if (otherBody && legsInHoles(locs).some(leg => isInside(otherBody, leg)))
    return `The ${otherName} covers that hole.`;
  if (body && legsInHoles(other.holes).some(leg => isInside(body, leg)))
    return 'It would sit on top of another part’s legs.';
  if (body && otherBody && overlap(body, otherBody)) return `It would bump into the ${otherName}.`;
  return null;
}

/** Finds the spot nearest to `wanted` (a position for the first leg) where the part fits. */
export function findPlacement(
  items: Item[],
  find: FindPart,
  def: PartDef,
  offsets: Point[],
  rot: number,
  wanted: Point,
  ignoreId?: string,
  maxDistance = SNAP_DISTANCE,
): Placement {
  const tryAt = (firstLeg: Point) => {
    const points = shifted(offsets, firstLeg);
    const ids = points.map(({ x, z }) => holeAt(x, z)?.id);
    const problem = placementProblem(items, find, def, ids, rot, ignoreId);
    const placement: Placement = { points, holes: problem ? null : (ids as string[]), problem };
    return { placement, isOverHoles: ids.every(Boolean) };
  };

  const nearest = snapToGrid(wanted);
  let bestFailure: Placement | undefined;
  for (const firstLeg of gridAround(nearest, wanted, maxDistance)) {
    const { placement, isOverHoles } = tryAt(firstLeg);
    if (placement.holes) return placement;
    // "There is already a leg there" says more than "not over a hole".
    if (isOverHoles) bestFailure ??= placement;
  }
  return bestFailure ?? tryAt(nearest).placement;
}

/** Grid positions within reach of `wanted`, nearest first. */
function gridAround(middle: Point, wanted: Point, maxDistance: number): Point[] {
  const steps = Math.ceil(maxDistance);
  const spots: Point[] = [];
  for (let dx = -steps; dx <= steps; dx++)
    for (let dz = -steps; dz <= steps; dz++) spots.push({ x: middle.x + dx, z: middle.z + dz });
  return spots
    .filter(spot => distance(spot, wanted) <= maxDistance)
    .sort((a, b) => distance(a, wanted) - distance(b, wanted));
}

/** Finds a free power socket for a part with a plug. */
export function findSocket(
  items: Item[],
  find: FindPart,
  def: PartDef,
): Pick<Placement, 'holes' | 'problem'> {
  let problem = NO_SOCKET;
  for (const item of items) {
    const jacks = find(item.part)?.posts?.filter(post => post.kind === 'jack') ?? [];
    if (jacks.length < def.pins.length) continue;
    const holes = def.pins.map((_, i) => postLoc(item.id, jacks[i]!.id));
    if (!placementProblem(items, find, def, holes, item.rot)) return { holes, problem: null };
    problem = 'The power socket is already in use. Take out the other plug first.';
  }
  return { holes: null, problem };
}

/** Turns a placed part to the next quarter turn that fits. Returns null when there is no room. */
export function rotateItem(items: Item[], find: FindPart, item: Item): Item | null {
  const def = find(item.part);
  if (!def) return null;
  const middle = center(item.holes.map(id => hole(id)!));
  for (const quarterTurns of [1, 2, 3]) {
    const offsets = offsetsOf(item).map(offset => turned(offset, quarterTurns));
    const rot = (item.rot + quarterTurns) % 4;
    const newMiddle = center(offsets);
    const firstLeg = { x: middle.x - newMiddle.x, z: middle.z - newMiddle.z };
    const { holes } = findPlacement(items, find, def, offsets, rot, firstLeg, item.id);
    if (holes) return { ...item, holes, rot };
  }
  return null;
}
