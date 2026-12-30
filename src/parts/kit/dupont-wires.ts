import type { PartDef } from '../types';

export default {
  id: 'dupont-wires',
  name: 'Female-male wire',
  category: 'Wires',
  quantity: 20,
  keywords: 'dupont cable socket pin',
  legs: 'wire',
  pins: [
    { id: '1', name: 'Pin end', info: 'Goes into a hole.', at: [0, 0] },
    {
      id: '2',
      name: 'Socket end',
      fits: 'post',
      info: 'Slides over a metal pin, like the ones on the power module or a pin header.',
      at: [6, 0],
    },
  ],
  joins: [['1', '2']],
  props: { color: '#f07818' },
  info: {
    what: 'A wire with a pin on one end and a socket on the other. It joins a hole to a metal pin.',
    direction: 'No + or −.',
    howTo:
      'Press W, then click a hole and a metal pin, in any order. The app picks this wire by itself when one end is on a pin.',
  },
  shape: { kind: 'wire', socket: true },
  sim: { model: 'wire' },
} satisfies PartDef;
