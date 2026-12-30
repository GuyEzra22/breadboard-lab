// Which holes are joined to which, through the board's metal, wires, and parts that join their own legs.
// This is only about metal touching metal. It says nothing about voltage or current.
import type { FindPart, Item } from './circuit';
import { hole, joinedHoles, stripOf } from './holes';
import { locate, locName, postLoc, postOf } from './locate';

export interface Trace {
  /** Every joined hole, with its distance along the metal from the starting point. */
  holes: Map<string, number>;
  /** Pieces of metal reached, nearest first: strips, and posts on parts. */
  strips: string[];
  /** Items that carry the connection from one piece to another. */
  through: Set<string>;
}

/** The piece of metal a leg touches: a strip of the board, or a post on a part. */
export function metalOf(loc: string, items: Item[], find: FindPart, split = false): string {
  if (hole(loc)) return stripOf(loc, split);
  const t = postOf(loc, items, find);
  const leg = t ? find(t.item.part)!.pins.findIndex(p => p.id === t.post.id) : -1;
  return leg >= 0 ? metalOf(t!.item.holes[leg]!, items, find, split) : loc;
}

/** Pairs of places joined by a wire or inside a part. */
export function links(items: Item[], find: FindPart): { a: string; b: string; item: string }[] {
  return items.flatMap(item => {
    const def = find(item.part);
    const joins = typeof def?.joins === 'function' ? def.joins(item.props) : (def?.joins ?? []);
    const at = (id: string) => {
      const leg = def!.pins.findIndex(p => p.id === id);
      return leg >= 0 ? item.holes[leg]! : postLoc(item.id, id);
    };
    return joins.map(([p, q]) => ({ a: at(p), b: at(q), item: item.id }));
  });
}

export function trace(items: Item[], find: FindPart, start: string, split = false): Trace {
  const all = links(items, find).map(l => ({
    ...l,
    ma: metalOf(l.a, items, find, split),
    mb: metalOf(l.b, items, find, split),
  }));
  const out: Trace = { holes: new Map(), strips: [], through: new Set() };
  const gap = (a: string, b: string) => {
    const p = locate(a, items, find)!;
    const q = locate(b, items, find)!;
    return Math.hypot(p.x - q.x, p.z - q.z);
  };
  const waiting = [{ entry: start, metal: metalOf(start, items, find, split), far: 0 }];
  while (waiting.length) {
    waiting.sort((a, b) => a.far - b.far);
    const { entry, metal, far } = waiting.shift()!;
    if (out.strips.includes(metal)) continue;
    out.strips.push(metal);
    if (hole(entry))
      for (const h of joinedHoles(entry, split)) out.holes.set(h.id, far + gap(entry, h.id));
    for (const l of all)
      for (const [from, m, to, next] of [
        [l.a, l.ma, l.b, l.mb],
        [l.b, l.mb, l.a, l.ma],
      ] as const) {
        if (m !== metal) continue;
        out.through.add(l.item);
        waiting.push({ entry: to, metal: next, far: (out.holes.get(from) ?? far) + gap(from, to) });
      }
  }
  return out;
}

/** Groups of strips that are one piece of metal. Only strips with a leg in them. */
export function nets(items: Item[], find: FindPart, split = false): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const h of items.flatMap(i => i.holes)) {
    if (!hole(h) || seen.has(stripOf(h, split))) continue;
    const strips = trace(items, find, h, split).strips.filter(s => s[0] !== '@');
    strips.forEach(s => seen.add(s));
    out.push(strips);
  }
  return out;
}

/** Plain-word name of a strip or post. */
export function stripName(
  strip: string,
  items: Item[] = [],
  find: FindPart = () => undefined,
): string {
  if (strip[0] === '@') return locName(strip, items, find);
  const rail = /^([FB])([+-])(?::(\w+))?$/.exec(strip);
  if (rail)
    return `${rail[1] === 'F' ? 'front' : 'back'} ${rail[2] === '+' ? '+' : '−'} rail${rail[3] ? ` (${rail[3]} half)` : ''}`;
  const [rows, column] = strip.split(':');
  return `column ${column}, ${rows!.replace('-', ' to ')}`;
}
