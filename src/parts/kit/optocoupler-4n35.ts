import type { PartDef } from '../types';

// Legs and limits: Vishay 4N35 datasheet (document 83717).
export default {
  id: 'optocoupler-4n35',
  name: '4N35 optocoupler',
  category: 'Chips and transistors',
  quantity: 1,
  keywords: 'opto isolator light chip switch',
  legs: 'rigid',
  pins: [
    {
      id: 'A',
      name: 'Leg 1 (light +)',
      short: '1',
      info: 'The + side of the light inside. It always needs a resistor.',
      at: [0, 0],
    },
    {
      id: 'K',
      name: 'Leg 2 (light −)',
      short: '2',
      info: 'The − side of the light inside.',
      at: [1, 0],
    },
    {
      id: 'NC',
      name: 'Leg 3 (not used)',
      short: '3',
      info: 'Joined to nothing inside. Leave it empty.',
      at: [2, 0],
    },
    {
      id: 'E',
      name: 'Leg 4 (out, −)',
      short: '4',
      info: 'The way out of the switch side. Goes toward −. It’s the emitter of a transistor.',
      at: [2, -3],
    },
    {
      id: 'C',
      name: 'Leg 5 (out, +)',
      short: '5',
      info: 'The way into the switch side. Comes from +, through the thing you want to switch. It’s the collector.',
      at: [1, -3],
    },
    {
      id: 'B',
      name: 'Leg 6 (base)',
      short: '6',
      info: 'The control leg of the transistor. The light does its job, so leave it empty.',
      at: [0, -3],
    },
  ],
  body: { w: 2.9, d: 2.5, cx: 1, cz: -1.5 },
  info: {
    what: 'A light and a light-controlled switch in one chip. When the light is on, current can flow on the other side. The two sides never touch, so one circuit can safely control another. That is called an optocoupler.',
    direction:
      'Yes, direction matters. Leg 1 is next to the dot. Legs 1, 2, 3 go along that side, then 4, 5, 6 come back along the other side.',
    howTo:
      'Place it across the groove in the middle of the board. Send current through a 330 ohm resistor into leg 1 and out of leg 2. On the other side, put your LED with its resistor between + and leg 5, and connect leg 4 to −.',
    check:
      'The datasheet promises that at least as much current can flow on the switch side as goes into the light, when 10 mA goes in. The simulation uses exactly that much. A real one often lets more through.',
  },
  shape: { kind: 'chip', perSide: 3, print: '4N35', dot: true },
  sim: { model: 'optocoupler' },
} satisfies PartDef;
