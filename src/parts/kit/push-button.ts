import type { PartDef } from '../types';

export default {
  id: 'push-button',
  name: 'Push button',
  category: 'Buttons and knobs',
  quantity: 10,
  keywords: 'switch key tactile',
  legs: 'rigid',
  pins: [
    { id: 'A1', name: 'Leg A1', info: 'Always joined to A2.', at: [0, 0] },
    { id: 'A2', name: 'Leg A2', info: 'Always joined to A1.', at: [0, -3] },
    { id: 'B1', name: 'Leg B1', info: 'Always joined to B2.', at: [2, 0] },
    { id: 'B2', name: 'Leg B2', info: 'Always joined to B1.', at: [2, -3] },
  ],
  joins: [
    ['A1', 'A2'],
    ['B1', 'B2'],
  ],
  body: { w: 2.4, d: 2.4, cx: 1, cz: -1.5 },
  info: {
    what: 'Joins its two sides while you press it, and lets go when you stop.',
    direction: 'No + or −. But the 4 legs are really 2 pairs: A1 with A2, and B1 with B2.',
    howTo:
      'Place it across the groove in the middle of the board. Press it by clicking it and holding. Connect one wire to an A leg and the other to a B leg. If you use A1 and A2, it acts as if it’s always pressed.',
    check:
      'We could not confirm from a datasheet which legs are joined on your exact button. This model uses the usual layout: legs facing each other across the groove are joined. To be safe on the real board, use two legs in opposite corners. They are on different sides in either layout.',
  },
  shape: { kind: 'button' },
  sim: { model: 'button' },
} satisfies PartDef;
