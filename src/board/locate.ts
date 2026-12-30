// A leg is either in a hole ("a15") or on another part's post ("@itemId.postId"). This finds where that is.
import type { PostDef } from '../parts/types';
import { turned, type FindPart, type Item } from './circuit';
import { hole, holeName, type Point } from './holes';

/** y is the height above the board's surface. */
export interface Spot extends Point {
  y: number;
}

export const postLoc = (itemId: string, postId: string) => `@${itemId}.${postId}`;
export function parsePost(loc: string): { item: string; post: string } | null {
  if (loc[0] !== '@') return null;
  const dot = loc.lastIndexOf('.');
  return { item: loc.slice(1, dot), post: loc.slice(dot + 1) };
}
export function postOf(
  loc: string,
  items: Item[],
  find: FindPart,
): { item: Item; post: PostDef } | null {
  const p = parsePost(loc);
  const item = p && items.find(i => i.id === p.item);
  const post = item && find(item.part)?.posts?.find(x => x.id === p!.post);
  return item && post ? { item, post } : null;
}

export function locate(loc: string, items: Item[], find: FindPart): Spot | null {
  const h = hole(loc);
  if (h) return { x: h.x, y: 0, z: h.z };
  const t = postOf(loc, items, find);
  const first = t && hole(t.item.holes[0]!);
  if (!t || !first) return null;
  const at = turned({ x: t.post.at[0], z: t.post.at[2] }, t.item.rot);
  return { x: first.x + at.x, y: t.post.at[1], z: first.z + at.z };
}

export function locName(loc: string, items: Item[], find: FindPart): string {
  const t = postOf(loc, items, find);
  return t
    ? `${t.post.name} on the ${find(t.item.part)!.name.toLowerCase()}`
    : hole(loc)
      ? holeName(loc)
      : 'nowhere';
}
