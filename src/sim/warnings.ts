// Problems you can see from how things are connected, even before current flows.
import type { FindPart, Item } from '../board/circuit';
import { links, metalOf } from '../board/connect';
import { postLoc } from '../board/locate';
import type { Warning } from './model';

/** Joins metal into groups through wires, and optionally as if every button were pressed. */
function groups(items: Item[], find: FindPart, split: boolean, pressAll: boolean) {
  const parent = new Map<string, string>();
  const root = (n: string): string => {
    const p = parent.get(n) ?? n;
    return p === n ? n : root(p);
  };
  const metal = (loc: string) => metalOf(loc, items, find, split);
  for (const l of links(items, find)) parent.set(root(metal(l.a)), root(metal(l.b)));
  if (pressAll)
    for (const i of items)
      if (find(i.part)?.sim?.model === 'button')
        parent.set(root(metal(i.holes[0]!)), root(metal(i.holes[2]!)));
  return (loc: string) => root(metal(loc));
}

export function boardWarnings(items: Item[], find: FindPart, split: boolean): Warning[] {
  const out: Warning[] = [];
  const now = groups(items, find, split, false);
  const pressed = groups(items, find, split, true);
  const modules = items.filter(i => find(i.part)?.sim?.model === 'power-module');
  const plus = new Set(
    modules
      .flatMap(m => [
        ...(m.props.front !== 'off' ? [m.holes[0]!] : []),
        ...(m.props.back !== 'off' ? [m.holes[6]!] : []),
        postLoc(m.id, '5V-1'),
        postLoc(m.id, '3V-1'),
      ])
      .map(pressed),
  );
  const minus = new Set(modules.map(m => pressed(postLoc(m.id, 'in-'))));

  for (const i of items) {
    const def = find(i.part)!;
    if (def.legs === 'bendy' && now(i.holes[0]!) === now(i.holes[1]!))
      out.push({
        id: `${i.id}/bypass`,
        level: 'watch',
        title: `Both legs of the ${def.name.toLowerCase().replace('led', 'LED')} are joined`,
        text: 'They touch the same piece of metal, so electricity goes around the part and it does nothing. Move one leg to another column.',
        items: [i.id],
      });
    else if (def.sim?.model === 'led') {
      const [a, b] = [pressed(i.holes[0]!), pressed(i.holes[1]!)];
      if (a !== b && ((plus.has(a) && minus.has(b)) || (plus.has(b) && minus.has(a))))
        out.push({
          id: `${i.id}/bare`,
          level: 'danger',
          title: 'LED without a resistor',
          text: 'Nothing limits the current through this LED, so a real one can burn out. Put a 220 ohm resistor in line with it.',
          items: [i.id],
        });
    }
  }
  for (const m of modules) {
    const at = (h: string) => metalOf(h, items, find, split);
    if (/^[FB]-/.test(at(m.holes[0]!)))
      out.push({
        id: `${m.id}/swapped`,
        level: 'danger',
        title: 'The power module is the wrong way round',
        text: 'Its + legs are in the − rails, so + and − are swapped on the whole board. Move it to the other end of the board, or turn it.',
        items: [m.id],
      });
    // 5V and 3.3V joined together.
    if (now(postLoc(m.id, '5V-1')) === now(postLoc(m.id, '3V-1')))
      out.push({
        id: `${m.id}/mixed`,
        level: 'danger',
        title: 'Two different voltages are joined',
        text: 'A wire joins 5V to 3.3V. Parts made for 3.3V can break. Set both yellow jumpers to the same voltage, or take out the wire.',
        items: [m.id],
      });
  }
  return out;
}
