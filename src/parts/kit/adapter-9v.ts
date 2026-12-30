import type { PartDef } from '../types';

export default {
  id: 'adapter-9v',
  name: '9V DC adapter',
  category: 'Power',
  quantity: 1,
  owned: false,
  keywords: 'wall plug power source jack',
  legs: 'plug',
  pins: [
    {
      id: '+',
      name: 'Plug, inside (+)',
      polarity: '+',
      fits: 'jack',
      info: 'The hole in the middle of the plug.',
      at: [0, 0],
    },
    {
      id: '-',
      name: 'Plug, outside (−)',
      polarity: '-',
      fits: 'jack',
      info: 'The metal around the outside of the plug.',
      at: [0, 0],
    },
  ],
  info: {
    what: 'Feeds the power supply module from a wall socket. It does the same job as the battery, but never runs out.',
    direction:
      'The middle of the plug must be +. Look for a small drawing of a circle with + in the middle on the adapter’s label.',
    howTo:
      'Place the power supply module first, then drag the adapter onto the board. It plugs itself in.',
    check:
      'You don’t own this yet. Buy one that says 9V DC, with + in the middle of the plug. The simulation assumes it’s strong enough (1A) and holds a steady 9V.',
  },
  shape: { kind: 'adapter' },
  sim: { model: 'source', volts: 9, ohms: 0.2 },
} satisfies PartDef;
