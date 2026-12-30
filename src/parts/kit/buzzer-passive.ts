import type { PartDef } from '../types';

export default {
  id: 'buzzer-passive',
  name: 'Passive buzzer',
  category: 'Sound',
  quantity: 1,
  keywords: 'sound speaker tone melody',
  legs: 'rigid',
  pins: [
    { id: '+', name: 'Leg +', info: 'Either way round works.', at: [0, 0] },
    { id: '-', name: 'Leg −', info: 'Either way round works.', at: [3, 0] },
  ],
  body: { w: 4.7, d: 4.7, cx: 1.5, cz: 0 },
  info: {
    what: 'A tiny speaker. It has nothing inside that makes a tone, so with steady power it only clicks once.',
    direction: 'Not for the sound. Some have a + on top, but they work both ways round.',
    howTo:
      'To play a tone, it needs power that switches on and off thousands of times a second. A small computer board can do that, and nothing in this app can yet. Don’t leave it on steady power, because it gets warm.',
    check:
      'We don’t know the exact type in your kit. The simulation uses 42 ohm, which is common for this size. Others have 16 ohm and take even more current.',
  },
  shape: { kind: 'buzzer', sticker: false },
  sim: { model: 'buzzer-passive' },
} satisfies PartDef;
