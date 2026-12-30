import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'transistor-pn2222',
  name: 'PN2222 transistor',
  category: 'Chips and transistors',
  quantity: 5,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: {
    what: 'A switch that is controlled by a small amount of electricity.',
    direction: '',
    howTo: '',
  },
} satisfies PartDef;
