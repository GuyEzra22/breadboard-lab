import type { PartDef } from '../types';

export default {
  id: 'diode',
  name: 'Diode',
  category: 'Chips and transistors',
  quantity: 5,
  keywords: '1N4007 rectifier one way stripe',
  legs: 'bendy',
  reach: { min: 4, max: 16 },
  pins: [
    {
      id: '+',
      name: 'Plain end (+)',
      polarity: '+',
      info: 'Goes toward the + side of the power. Its real name is the anode.',
      at: [0, 0],
    },
    {
      id: '-',
      name: 'Stripe end (−)',
      polarity: '-',
      info: 'Goes toward the − side of the power. Its real name is the cathode.',
      at: [5, 0],
    },
  ],
  info: {
    what: 'Lets electricity flow in one direction only, like a one-way street. It protects parts from power that is connected backwards.',
    direction:
      'Yes, direction matters. Electricity goes in at the plain end and comes out at the end with the stripe. The other way round, it blocks.',
    howTo:
      'Put it in line with the part you want to protect, with the stripe toward the − side. It uses up about 0.6V to 0.7V, so the rest of the circuit gets a little less. It doesn’t limit the current: an LED still needs its resistor.',
    check:
      'These values are for a 1N4007. That name should be printed on the black body. A diode with another name can have other limits.',
  },
  shape: { kind: 'diode' },
  sim: { model: 'diode' },
} satisfies PartDef;
