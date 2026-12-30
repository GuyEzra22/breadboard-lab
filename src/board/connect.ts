// Which holes are joined to which, through the board's metal, wires, and parts that join their own legs.
// This is only about metal touching metal. It says nothing about voltage or current.
import type { FindPart, Item } from './circuit';
import { distance } from './geometry';
import { hole, isRail, joinedHoles, railName, stripOf } from './holes';
import { holeUnder, legLoc, locate, locName, parsePost, postLoc } from './locate';

export interface Trace {
  /** Every joined hole, with its distance along the metal from the starting point. */
  holes: Map<string, number>;
  /** Pieces of metal reached, nearest first: strips, and posts on parts. */
  strips: string[];
  /** Items that carry the connection from one piece to another. */
  through: Set<string>;
}

/** The piece of metal a loc touches: a strip of the board, or a post on a part. */
export function metalOf(loc: string, items: Item[], find: FindPart, split = false): string {
  const id = holeUnder(loc, items, find);
  return id ? stripOf(id, split) : loc;
}

/** Pairs of places joined by a wire or inside a part. */
export function links(items: Item[], find: FindPart): { a: string; b: string; item: string }[] {
  return items.flatMap(item => {
    const def = find(item.part);
    if (!def?.joins) return [];
    const joins = typeof def.joins === 'function' ? def.joins(item.props) : def.joins;
    // An end is a leg, or a post that belongs to no leg.
    const locOf = (id: string) => legLoc(item, def, id) ?? postLoc(item.id, id);
    return joins.map(([a, b]) => ({ a: locOf(a), b: locOf(b), item: item.id }));
  });
}

/** Follows the metal from one place to everything joined to it, nearest first. */
export function trace(items: Item[], find: FindPart, start: string, split = false): Trace {
  const metal = (loc: string) => metalOf(loc, items, find, split);
  const gap = (a: string, b: string) => distance(locate(a, items, find)!, locate(b, items, find)!);
  const bridges = links(items, find).flatMap(({ a, b, item }) => [
    { from: a, to: b, metal: metal(a), item },
    { from: b, to: a, metal: metal(b), item },
  ]);

  const found: Trace = { holes: new Map(), strips: [], through: new Set() };
  const waiting = [{ entry: start, far: 0 }];
  while (waiting.length) {
    waiting.sort((a, b) => a.far - b.far);
    const { entry, far } = waiting.shift()!;
    const here = metal(entry);
    if (found.strips.includes(here)) continue;
    found.strips.push(here);

    if (hole(entry))
      for (const { id } of joinedHoles(entry, split)) found.holes.set(id, far + gap(entry, id));
    for (const bridge of bridges) {
      if (bridge.metal !== here) continue;
      found.through.add(bridge.item);
      const reached = found.holes.get(bridge.from) ?? far;
      waiting.push({ entry: bridge.to, far: reached + gap(bridge.from, bridge.to) });
    }
  }
  return found;
}

/** Groups of strips that are one piece of metal. Only strips with a leg in them. */
export function nets(items: Item[], find: FindPart, split = false): string[][] {
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const loc of items.flatMap(item => item.holes)) {
    if (!hole(loc) || seen.has(stripOf(loc, split))) continue;
    const strips = trace(items, find, loc, split).strips.filter(strip => !parsePost(strip));
    strips.forEach(strip => seen.add(strip));
    groups.push(strips);
  }
  return groups;
}

/** Plain-word name of a strip or post. */
export function stripName(
  strip: string,
  items: Item[] = [],
  find: FindPart = () => undefined,
): string {
  if (parsePost(strip)) return locName(strip, items, find);
  const [name, part] = strip.split(':');
  if (isRail(strip)) return part ? `${railName(name!)} (${part} half)` : railName(name!);
  return `column ${part}, ${name!.replace('-', ' to ')}`;
}
