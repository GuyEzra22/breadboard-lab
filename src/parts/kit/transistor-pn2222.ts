import type { PartDef } from '../types';

export default {
  id: 'transistor-pn2222',
  name: 'PN2222 transistor',
  category: 'Chips and transistors',
  quantity: 5,
  keywords: '2n2222 npn switch amplifier',
  legs: 'rigid',
  pins: [
    {
      id: 'E',
      name: 'Leg E',
      info: 'The way out. Goes to the − side. E stands for emitter.',
      at: [0, 0],
    },
    {
      id: 'B',
      name: 'Leg B',
      info: 'The control leg. A small current into it switches the transistor on. It always needs a resistor. B stands for base.',
      at: [1, 0],
    },
    {
      id: 'C',
      name: 'Leg C',
      info: 'The way in. Goes to the − side of the thing you want to switch. C stands for collector.',
      at: [2, 0],
    },
  ],
  body: { w: 1.95, d: 1.5, cx: 1, cz: -0.2 },
  info: {
    what: 'A switch that is controlled by electricity. A small current into leg B lets a current up to about 200 times bigger flow from C to E.',
    direction:
      'Yes, direction matters. With the flat side facing you, the legs are E, B, C from left to right.',
    howTo:
      'Connect E to −. Put the thing you want to switch, like an LED with its resistor, between + and C. Then give B a small current through a 1K to 10K resistor.',
    check:
      'The leg order E, B, C is from the PN2222 datasheet. Some look-alikes, such as the P2N2222A, have it the other way round. Read the print on yours.',
  },
  shape: { kind: 'transistor' },
  sim: { model: 'transistor' },
} satisfies PartDef;
