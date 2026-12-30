import type { PartDef } from '../types';

export default {
  id: 'battery-9v',
  name: '9V battery with cable',
  category: 'Power',
  quantity: 1,
  owned: false,
  keywords: 'clip snap power source jack plug',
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
  props: { volts: 9 },
  options: [
    {
      prop: 'volts',
      label: 'Battery',
      choices: [
        { value: 9, label: 'New (9V)' },
        { value: 6, label: 'Nearly empty (6V)' },
      ],
    },
  ],
  info: {
    what: 'Gives power to the power supply module.',
    direction:
      'The clip only fits the battery one way, and the round plug only fits the module’s socket. The middle of the plug must be +.',
    howTo:
      'Place the power supply module first, then drag the battery onto the board. It plugs itself in. Take the plug out when you’re done, or the battery runs down.',
    check:
      'You don’t own this yet. When you buy the cable, get one with a round plug, not bare wires. A battery’s inner resistance changes with brand and age. We couldn’t confirm one number, so the simulation assumes 1.7 ohm.',
  },
  shape: { kind: 'battery' },
  sim: { model: 'source', volts: 9, ohms: 1.7 },
} satisfies PartDef;
