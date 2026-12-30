import type { PartDef } from '../types';
import { RED_WIRE } from '../wire-colors';

export default {
  id: 'jumper-wires',
  name: 'Jumper wire',
  category: 'Wires',
  quantity: 65,
  keywords: 'cable lead pack male',
  legs: 'wire',
  pins: [
    { id: '1', name: 'End 1', info: 'Either end. Both ends are the same.', at: [0, 0] },
    { id: '2', name: 'End 2', info: 'The other end.', at: [5, 0] },
  ],
  joins: [['1', '2']],
  props: { color: RED_WIRE },
  info: {
    what: 'Joins two holes, as if they were the same piece of metal. The color changes nothing. It only helps you keep track.',
    direction: 'No + or −. Many people use red for + and black for −.',
    howTo: 'Press W, then click the first hole and the second hole. Drag an end to move it.',
  },
  shape: { kind: 'wire' },
  sim: { model: 'wire' },
} satisfies PartDef;
