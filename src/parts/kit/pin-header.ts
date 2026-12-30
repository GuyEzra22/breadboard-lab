import type { PartDef } from '../types';

// One file, three lengths: a real strip has 40 pins and snaps into shorter pieces.
const piece = (n: number): PartDef => ({
  id: n === 40 ? 'pin-header' : `pin-header-${n}`,
  name: n === 40 ? 'Pin header, whole' : `Pin header, ${n} pins`,
  order: n,
  category: 'Boards and connectors',
  quantity: 2,
  keywords: 'strip male connector',
  legs: 'rigid',
  cutFrom: { part: 'pin-header', pieces: n, perWhole: 40 },
  pins: Array.from({ length: n }, (_, i) => ({
    id: String(i + 1),
    name: `Pin ${i + 1}`,
    info: 'Not joined to the other pins.',
    at: [i, 0] as [number, number],
  })),
  posts: Array.from({ length: n }, (_, i) => ({
    id: String(i + 1),
    name: `Pin ${i + 1}`,
    kind: 'post' as const,
    at: [i, 1.05, 0] as [number, number, number],
  })),
  info: {
    what: 'A row of metal pins. It lets you attach wires that have a socket on the end.',
    direction: 'No + or −. The pins aren’t joined to each other.',
    howTo:
      'Push it into a row of holes. Then slide the socket end of a female-male wire over a pin. A real strip has 40 pins and you snap off what you need.',
  },
  shape: { kind: 'header', pins: n },
  sim: { model: 'header' },
});
export default [piece(4), piece(8), piece(40)];
