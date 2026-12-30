// A leg is either in a hole ("a15") or on another part's post ("@itemId.postId").
// Such a place is called a loc. This file finds out where a loc is.
import type { PartDef, PostDef } from '../parts/types';
import type { FindPart, Item } from './circuit';
import { turned, type Point } from './geometry';
import { hole, holeName } from './holes';

export interface Spot extends Point {
  /** Height above the board's surface. */
  y: number;
}

export const postLoc = (itemId: string, postId: string) => `@${itemId}.${postId}`;

export function parsePost(loc: string): { item: string; post: string } | null {
  if (!loc.startsWith('@')) return null;
  const dot = loc.lastIndexOf('.');
  return { item: loc.slice(1, dot), post: loc.slice(dot + 1) };
}

export function postOf(
  loc: string,
  items: Item[],
  find: FindPart,
): { item: Item; post: PostDef } | null {
  const parsed = parsePost(loc);
  const item = parsed && items.find(candidate => candidate.id === parsed.item);
  const post = item && find(item.part)?.posts?.find(({ id }) => id === parsed!.post);
  return item && post ? { item, post } : null;
}

/** Where one of a part's legs is plugged in. Undefined when the part has no such leg. */
export const legLoc = (item: Item, def: PartDef, pinId: string): string | undefined =>
  item.holes[def.pins.findIndex(pin => pin.id === pinId)];

/**
 * The hole a loc reaches. A header pin is the top of a leg, so it reaches the hole under it.
 * Returns null for posts that are not joined to a leg, like the pins on the power module.
 */
export function holeUnder(loc: string, items: Item[], find: FindPart): string | null {
  if (hole(loc)) return loc;
  const target = postOf(loc, items, find);
  if (!target) return null;
  const next = legLoc(target.item, find(target.item.part)!, target.post.id);
  return next ? holeUnder(next, items, find) : null;
}

export function locate(loc: string, items: Item[], find: FindPart): Spot | null {
  const spot = hole(loc);
  if (spot) return { x: spot.x, y: 0, z: spot.z };
  const target = postOf(loc, items, find);
  const firstLeg = target && hole(target.item.holes[0]!);
  if (!target || !firstLeg) return null;
  const [x, y, z] = target.post.at;
  const offset = turned({ x, z }, target.item.rot);
  return { x: firstLeg.x + offset.x, y, z: firstLeg.z + offset.z };
}

/** Plain-word name of a hole or post. */
export function locName(loc: string, items: Item[], find: FindPart): string {
  if (hole(loc)) return holeName(loc);
  const target = postOf(loc, items, find);
  if (!target) return 'nowhere';
  return `${target.post.name} on the ${find(target.item.part)!.name.toLowerCase()}`;
}
